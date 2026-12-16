"""Файлы Safe Screen: список, загрузка и удаление в личной папке."""
import os
import time

from werkzeug.utils import secure_filename

from handlers.core_utils import SAFE_SCREEN_DIR
from services.errors import ApiError

# Разрешены только изображения и видео: файлы из этой папки отдаются обратно
# как есть, и загруженный .html исполнялся бы от имени этого сайта.
SAFE_SCREEN_VALID_EXTS = {
    '.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp',
    '.mp4', '.webm', '.mov', '.ogg', '.m4v',
}
VIDEO_EXTS = {'.mp4', '.webm', '.mov', '.ogg', '.m4v'}


def file_type_for(filename):
    ext = os.path.splitext(filename)[1].lower()
    return 'video' if ext in VIDEO_EXTS else 'image'


def list_files():
    os.makedirs(SAFE_SCREEN_DIR, exist_ok=True)
    files = []
    for name in os.listdir(SAFE_SCREEN_DIR):
        if name.startswith('.'):
            continue
        ext = os.path.splitext(name)[1].lower()
        if ext not in SAFE_SCREEN_VALID_EXTS:
            continue
        files.append({
            'filename': name,
            'url': f'/safe_screen/{name}',
            'type': file_type_for(name),
        })
    return files


def save_upload(file_storage):
    """Сохраняет файл и возвращает его описание; ошибки — ApiError."""
    if file_storage is None or not file_storage.filename:
        raise ApiError('Файл не выбран', 400)

    filename = secure_filename(file_storage.filename)
    if not filename:
        filename = f'upload_{int(time.time())}'

    ext = os.path.splitext(filename)[1].lower()
    if ext not in SAFE_SCREEN_VALID_EXTS:
        allowed = ext or 'без расширения'
        raise ApiError(
            f'Недопустимый тип файла ({allowed}). '
            'Разрешены только изображения и видео.',
            400,
        )

    os.makedirs(SAFE_SCREEN_DIR, exist_ok=True)
    file_storage.save(os.path.join(SAFE_SCREEN_DIR, filename))
    return {
        'filename': filename,
        'url': f'/safe_screen/{filename}',
        'type': file_type_for(filename),
    }


def delete_file(filename):
    """Удаляет файл по имени (только из папки Safe Screen)."""
    if not filename:
        raise ApiError('Filename is required', 400)
    clean_name = os.path.basename(filename)
    filepath = os.path.join(SAFE_SCREEN_DIR, clean_name)
    if not (os.path.exists(filepath) and os.path.isfile(filepath)):
        raise ApiError('File not found', 404)
    os.remove(filepath)
    return clean_name
