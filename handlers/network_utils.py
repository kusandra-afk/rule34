from urllib.parse import urlparse

NETWORK_MODE = 'lan'
NETWORK_MODE_LOCAL = 'local'
NETWORK_MODE_LAN = 'lan'


def set_network_mode(mode):
    """Set the network mode. Any value other than 'local' means LAN."""
    global NETWORK_MODE
    normalized = (mode or '').strip().lower()
    NETWORK_MODE = NETWORK_MODE_LOCAL if normalized == NETWORK_MODE_LOCAL else NETWORK_MODE_LAN
    return NETWORK_MODE


def is_allowed_origin(origin):
    if not origin:
        return False
    parsed = urlparse(origin)
    host = (parsed.hostname or '').lower()
    if not host:
        return False

    is_local_host = host in {'localhost', '127.0.0.1', '::1'} or host.endswith('.localhost')
    if NETWORK_MODE == NETWORK_MODE_LOCAL:
        return is_local_host

    is_lan_ip = False
    if host.startswith('192.168.') or host.startswith('10.'):
        is_lan_ip = True
    elif host.startswith('172.'):
        parts = host.split('.')
        if len(parts) == 4 and parts[1].isdigit():
            is_lan_ip = 16 <= int(parts[1]) <= 31

    return (
        is_local_host
        or host.endswith('.run.app')
        or host == 'google.com'
        or host.endswith('.google.com')
        or host == 'aistudio.google.com'
        or host.endswith('.aistudio.google.com')
        or is_lan_ip
    )


def is_allowed_target_url(target_url):
    try:
        parsed = urlparse(target_url)
    except Exception:
        return False
    if parsed.scheme not in {'http', 'https'}:
        return False
    host = (parsed.hostname or '').lower()
    return host in {'rule34.xxx', 'www.rule34.xxx', 'api.rule34.xxx'} or host.endswith('.rule34.xxx')
