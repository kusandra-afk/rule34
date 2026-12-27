import struct
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse, parse_qsl, urlencode, urlunparse
from flask import Blueprint, request, Response, stream_with_context, jsonify
from core.network import is_allowed_target_url
from services.credentials import get_saved_api_key, clear_creds
from services.rule34_api import REAL_USER_AGENT, session

proxy_bp = Blueprint('proxy_bp', __name__)

@proxy_bp.route('/proxy', methods=['GET', 'OPTIONS'])
def proxy():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})

    target_url = request.args.get('url', '').strip()
    if not target_url:
        return 'Missing url parameter', 400
    if not is_allowed_target_url(target_url):
        return 'Disallowed target URL', 400

    user_id, api_key = get_saved_api_key()

    response = None
    try:
        parsed = urlparse(target_url)
        query_params = parse_qsl(parsed.query, keep_blank_values=True)
        if user_id and api_key:
            if 'index.php' in parsed.path and 'page=dapi' in parsed.query:
                query_params.append(('user_id', user_id))
                query_params.append(('api_key', api_key))
            elif 'index.php' in parsed.path and 'page=favorites' in parsed.query:
                query_params.append(('user_id', user_id))
                query_params.append(('api_key', api_key))

        target_url = urlunparse((parsed.scheme, parsed.netloc, parsed.path, parsed.params, urlencode(query_params, doseq=True), parsed.fragment))

        is_api_like_url = (
            'autocomplete.php' in parsed.path
            or 'page=dapi' in parsed.query
            or 'page=favorites' in parsed.query
        )
        headers = {'User-Agent': REAL_USER_AGENT}
        if not is_api_like_url:
            # Keep binary media uncompressed so upstream Content-Length matches streamed bytes
            headers['Accept-Encoding'] = 'identity'
        if request.headers.get('Range'):
            headers['Range'] = request.headers.get('Range')
        response = session.get(target_url, headers=headers, timeout=30, stream=True)

        content_type = response.headers.get('content-type', '')
        is_api_request = (
            'json' in content_type.lower()
            or 'xml' in content_type.lower()
            or is_api_like_url
        )
        no_store_headers = {
            'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
            'Pragma': 'no-cache',
        }

        if response.status_code in (401, 403):
            try:
                error_data = response.content
            finally:
                response.close()
            error_preview = error_data[:200].decode('utf-8', errors='ignore')
            if response.status_code == 401 or "Missing authentication" in error_preview or "Unauthorized" in error_preview:
                clear_creds()
                return 'Rule34 API authorization error. Please sign in again.', 401
            retry_after = response.headers.get('retry-after')
            retry_headers = dict(no_store_headers)
            if retry_after:
                retry_headers['Retry-After'] = str(retry_after)
            return Response(error_data, status=response.status_code, headers=retry_headers, content_type=content_type or None)

        allowed_headers = [
            'content-type',
            'content-length',
            'content-range',
            'accept-ranges',
            'content-disposition',
            'retry-after'
        ]

        pass_headers = {}
        for name, value in response.headers.items():
            if name.lower() in allowed_headers and value:
                pass_headers[name] = str(value)

        # Раньше любой 4xx (кроме 401/403 выше) подменялся на 200: браузер
        # видел «успех» и пустое тело, а настоящая причина отказа rule34
        # терялась. Отдаём статус как есть.
        status_code = response.status_code

        if is_api_request:
            pass_headers.update(no_store_headers)
            try:
                content_data = response.content
            finally:
                # Тело прочитано целиком — соединение с rule34 больше не нужно.
                # Раньше его никто не закрывал, и сессия держала сокет до
                # следующего прохода сборщика мусора.
                response.close()
            text_preview = content_data[:200].decode('utf-8', errors='ignore') if content_data else ""
            if "Missing authentication" in text_preview or "Unauthorized" in text_preview:
                clear_creds()
                return 'Rule34 API authorization error. Please sign in again.', 401

            return Response(content_data, status=status_code, headers=pass_headers, content_type=content_type)

        raw_content_length = next(
            (v for k, v in response.headers.items() if k.lower() == 'content-length'),
            None,
        )
        if raw_content_length and str(raw_content_length).strip().isdigit():
            pass_headers['X-Original-Content-Length'] = str(raw_content_length).strip()
        pass_headers['X-Accel-Buffering'] = 'no'
        pass_headers.setdefault('Cache-Control', 'private, no-transform')

        def generate():
            try:
                for chunk in response.iter_content(chunk_size=16384):
                    if chunk:
                        yield chunk
            finally:
                # Браузер постоянно бросает начатые загрузки (скролл ленты,
                # перерисовка пазла). Flask закрывает генератор, а открытое
                # соединение с rule34 и его буфер оставались жить: под
                # нагрузкой такие «хвосты» копились сокетами, потоками и
                # памятью — вплоть до MemoryError в dev-сервере.
                response.close()

        return Response(stream_with_context(generate()), status=status_code, headers=pass_headers, content_type=content_type)

    except Exception as e:
        if response is not None:
            try:
                response.close()
            except Exception:
                pass
        return f"Proxy error: {str(e)}", 500


_MAX_DURATION_BATCH = 100
_DURATION_HEAD_BYTES = 65536
_DURATION_TAIL_BYTES = 196608
_MAX_REASONABLE_DURATION_SEC = 86400 * 7


_MOOV_CHILD_TYPES = {b'mvhd', b'trak', b'mvex', b'udta', b'meta', b'iods', b'pssh', b'free', b'skip', b'uuid'}
_EBML_UNKNOWN_SIZES = {(1 << (7 * i)) - 1 for i in range(1, 9)}


def _read_box_header(data: bytes, offset: int, end: int):
    if offset + 8 > end:
        return None
    size, box_type = struct.unpack('>I4s', data[offset:offset + 8])
    hdr_size = 8
    if size == 1:
        if offset + 16 > end:
            return None
        size = struct.unpack('>Q', data[offset + 8:offset + 16])[0]
        hdr_size = 16
    elif size == 0:
        size = end - offset
    if size < hdr_size:
        return None
    return size, box_type, hdr_size


def _parse_mvhd_payload(payload: bytes, total_box_size: int):
    if len(payload) < 20:
        return None
    version = payload[0]
    flags = payload[1:4]
    if flags != b'\x00\x00\x00':
        return None
    if version == 0:
        if total_box_size != 108 or len(payload) < 20:
            return None
        timescale, duration = struct.unpack('>II', payload[12:20])
    elif version == 1:
        if total_box_size != 120 or len(payload) < 32:
            return None
        timescale, duration = struct.unpack('>IQ', payload[20:32])
    else:
        return None
    if timescale <= 0:
        return None
    sec = duration / timescale
    if 0 < sec < _MAX_REASONABLE_DURATION_SEC:
        return sec
    return None


def _parse_mvhd_in_moov(data: bytes, body_start: int, moov_end: int):
    offset = body_start
    saw_known_child = False
    found_duration = None
    while offset < moov_end:
        hdr = _read_box_header(data, offset, moov_end)
        if hdr is None:
            return found_duration if saw_known_child else None
        size, box_type, hdr_size = hdr
        if offset + size > moov_end:
            return found_duration if saw_known_child else None
        if box_type not in _MOOV_CHILD_TYPES:
            return None
        saw_known_child = True
        if box_type == b'mvhd':
            dur = _parse_mvhd_payload(data[offset + hdr_size:offset + size], size)
            if dur is None:
                return None
            found_duration = dur
        offset += size
    return found_duration if saw_known_child else None


def _parse_mp4_mvhd_duration(data: bytes, is_head: bool = True):
    length = len(data)
    if is_head:
        offset = 0
        while offset < length:
            hdr = _read_box_header(data, offset, length)
            if hdr is None:
                return None
            size, box_type, hdr_size = hdr
            if box_type == b'moov':
                moov_end = min(length, offset + size)
                return _parse_mvhd_in_moov(data, offset + hdr_size, moov_end)
            if offset + size > length:
                return None
            offset += size
        return None

    # Tail buffer starts at an arbitrary offset inside the file, so validate candidate moov headers strictly.
    search_from = 0
    while search_from < length:
        pos = data.find(b'moov', search_from)
        if pos < 4:
            return None
        box_start = pos - 4
        hdr = _read_box_header(data, box_start, length)
        if hdr is not None:
            size, box_type, hdr_size = hdr
            if box_type == b'moov' and size >= 116 and box_start + size <= length:
                dur = _parse_mvhd_in_moov(data, box_start + hdr_size, box_start + size)
                if dur is not None:
                    return dur
        search_from = pos + 4
    return None


def _read_ebml_id(buf: bytes, offset: int, end: int):
    if offset >= end:
        return None, offset
    first = buf[offset]
    if first == 0:
        return None, offset
    vlen = 1
    mask = 0x80
    while vlen <= 4 and not (first & mask):
        mask >>= 1
        vlen += 1
    if vlen > 4 or offset + vlen > end:
        return None, offset
    value = first
    for i in range(1, vlen):
        value = (value << 8) | buf[offset + i]
    return value, offset + vlen


def _read_ebml_size(buf: bytes, offset: int, end: int):
    if offset >= end:
        return None, offset, False
    first = buf[offset]
    if first == 0:
        return None, offset, False
    vlen = 1
    mask = 0x80
    while vlen <= 8 and not (first & mask):
        mask >>= 1
        vlen += 1
    if offset + vlen > end:
        return None, offset, False
    value = first & (mask - 1)
    for i in range(1, vlen):
        value = (value << 8) | buf[offset + i]
    is_unknown = (vlen == 1 and value == 0x7F) or (
        vlen <= len(_EBML_UNKNOWN_SIZES) and value == (1 << (7 * vlen)) - 1
    )
    return value, offset + vlen, is_unknown


def _parse_webm_info(data: bytes, start: int, end: int):
    scale = 1_000_000
    raw_dur = None
    offset = start
    while offset < end:
        el_id, next_off = _read_ebml_id(data, offset, end)
        if el_id is None:
            break
        el_size, val_start, is_unknown = _read_ebml_size(data, next_off, end)
        if el_size is None or is_unknown:
            break
        val_end = val_start + el_size
        if val_end > end:
            break
        if el_id == 0x2AD7B1 and 1 <= el_size <= 8:
            parsed_scale = int.from_bytes(data[val_start:val_end], 'big')
            if parsed_scale > 0:
                scale = parsed_scale
        elif el_id == 0x4489:
            if el_size == 4:
                raw_dur = struct.unpack('>f', data[val_start:val_end])[0]
            elif el_size == 8:
                raw_dur = struct.unpack('>d', data[val_start:val_end])[0]
        offset = val_end
    if raw_dur is None:
        return None
    sec = raw_dur * scale / 1e9
    if 0 < sec < _MAX_REASONABLE_DURATION_SEC:
        return sec
    return None


def _parse_webm_duration(data: bytes, is_head: bool = True):
    # Only parse WebM from offset 0 so random bytes inside Cluster payloads can never match 0x4489.
    if not is_head or len(data) < 4 or data[:4] != b'\x1a\x45\xdf\xa3':
        return None
    length = len(data)
    offset = 0
    while offset < length:
        el_id, next_off = _read_ebml_id(data, offset, length)
        if el_id is None:
            return None
        el_size, val_start, is_unknown = _read_ebml_size(data, next_off, length)
        if el_size is None:
            return None
        if el_id == 0x18538067:  # Segment
            seg_end = length if is_unknown else min(length, val_start + el_size)
            seg_off = val_start
            while seg_off < seg_end:
                child_id, child_next = _read_ebml_id(data, seg_off, seg_end)
                if child_id is None:
                    return None
                child_size, child_val, child_unknown = _read_ebml_size(data, child_next, seg_end)
                if child_size is None:
                    return None
                if child_id == 0x1F43B675:  # Cluster (media payload starts here)
                    return None
                if child_id == 0x1549A966 and not child_unknown:  # Info
                    return _parse_webm_info(data, child_val, min(seg_end, child_val + child_size))
                if child_unknown:
                    return None
                seg_off = child_val + child_size
            return None
        if is_unknown or val_start + el_size > length:
            return None
        offset = val_start + el_size
    return None


def _probe_single_video_duration(item):
    post_id, url = item
    is_webm = urlparse(url).path.lower().endswith('.webm')
    parse_fn = _parse_webm_duration if is_webm else _parse_mp4_mvhd_duration

    resp = None
    try:
        resp = session.get(
            url,
            headers={'User-Agent': REAL_USER_AGENT, 'Range': f'bytes=0-{_DURATION_HEAD_BYTES - 1}'},
            timeout=5,
            stream=False,
        )
        content_range = resp.headers.get('content-range', '')
        data = resp.content or b''
    except Exception:
        return post_id, None
    finally:
        if resp is not None:
            resp.close()

    duration = parse_fn(data, True)
    if duration is None and not is_webm and '/' in content_range:
        total_str = content_range.rsplit('/', 1)[-1].strip()
        if total_str.isdigit():
            total = int(total_str)
            if total > _DURATION_HEAD_BYTES:
                tail_start = max(_DURATION_HEAD_BYTES, total - _DURATION_TAIL_BYTES)
                resp2 = None
                try:
                    resp2 = session.get(
                        url,
                        headers={'User-Agent': REAL_USER_AGENT, 'Range': f'bytes={tail_start}-{total - 1}'},
                        timeout=5,
                        stream=False,
                    )
                    duration = parse_fn(resp2.content or b'', False)
                except Exception:
                    return post_id, None
                finally:
                    if resp2 is not None:
                        resp2.close()

    return post_id, round(duration, 2) if duration is not None else None


@proxy_bp.route('/api/video-durations', methods=['POST'])
def video_durations():
    payload = request.get_json(silent=True) or {}
    raw_items = payload.get('items')
    if not isinstance(raw_items, list):
        return jsonify({'ok': False, 'error': 'Invalid items'}), 400

    valid_items = []
    seen = set()
    for entry in raw_items[:_MAX_DURATION_BATCH]:
        if not isinstance(entry, dict):
            continue
        post_id = str(entry.get('id', '')).strip()
        url = str(entry.get('url', '')).strip()
        if not post_id or not url or post_id in seen:
            continue
        if not is_allowed_target_url(url):
            continue
        seen.add(post_id)
        valid_items.append((post_id, url))

    if not valid_items:
        return jsonify({'ok': True, 'durations': {}})

    durations = {}
    workers = min(16, len(valid_items))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for post_id, dur in pool.map(_probe_single_video_duration, valid_items):
            if dur is not None:
                durations[post_id] = dur

    return jsonify({'ok': True, 'durations': durations})
