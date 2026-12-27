# Worker API

Публичная веб-сборка размещается на Cloudflare Pages. Worker обслуживает
игровые API и каталог открытых комнат; D1 хранит кэш классификации и сведения
о комнатах. Веб-клиент обращается к Worker для «Больше / Меньше» и поиска
комнат в онлайн-лобби пазла и «Больше / Меньше».

Маршруты Worker: `/api/game/classify`, `/api/game/prefetch` и `/api/rooms/*`.
Привязка D1 описана в `wrangler.toml`, схема — в `schema.sql`.

Установите зависимости из каталога `worker`:

```sh
npm install
```

Создайте таблицы D1 из `schema.sql`, затем проверьте сборку и разверните Worker:

```sh
npx wrangler d1 execute rule34-gallery --remote --file schema.sql
npx wrangler deploy
```

`wrangler.toml` связывает Worker с базой D1 `rule34-gallery`.
