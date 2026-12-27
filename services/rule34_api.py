import json
import requests
from concurrent.futures import ThreadPoolExecutor
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
from services.credentials import get_saved_api_key


REAL_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

session = requests.Session()

adapter = HTTPAdapter(
    max_retries=Retry(total=3, connect=3, backoff_factor=0.1),
    pool_connections=20,
    pool_maxsize=50
)
session.mount('https://', adapter)
session.mount('http://', adapter)

def fetch_post_data(post_id):
    try:
        user_id, api_key = get_saved_api_key()
        url = f"https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&id={post_id}&json=1&fields=tag_info"
        if user_id:
            url += f"&user_id={user_id}"
        if api_key:
            url += f"&api_key={api_key}"
        headers = {'User-Agent': REAL_USER_AGENT}
        response = session.get(url, headers=headers, timeout=10)
        if response.status_code == 200:
            text = response.text
            if text and text.strip().startswith('['):
                posts = json.loads(text)
                if isinstance(posts, list) and len(posts) > 0:
                    return posts[0]
    except Exception as e:
        print(f'Error fetching post data for ID {post_id}: {e}')
    return None

POST_FETCH_WORKERS = 6

API_POSTS_PAGE_LIMIT = 1000

def fetch_posts_data_parallel(post_ids):
    """Тянет данные постов по списку ID параллельно вместо последовательного
    цикла. Данные НЕ кэшируются — каждый вызов реально идёт в API, чтобы
    информация всегда была свежей; ускорение достигается только за счёт
    одновременности запросов. Возвращает {str(post_id): post_dict}, и только
    для тех ID, по которым API реально что-то отдал."""
    ids = [str(pid) for pid in post_ids if pid]
    if not ids:
        return {}
    result = {}
    with ThreadPoolExecutor(max_workers=min(POST_FETCH_WORKERS, len(ids))) as pool:
        for pid, post in zip(ids, pool.map(fetch_post_data, ids)):
            if post:
                result[pid] = post
    return result
