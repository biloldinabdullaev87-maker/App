# ГОТОВЫЙ ПРОМПТ: пересобрать и доработать Telegram-бота «Five Letter Gem Hunter»

> **Владельцу:** скопируйте этот файл целиком в другой ИИ (ChatGPT, Claude, Cursor, Replit Agent и т. п.) одним сообщением. Если чат не принимает такой длинный текст, прикрепите файл. Токен бота **не вписывайте сюда**: передайте его ИИ отдельно или сразу положите в `.env`.

---

## 0. Задание для тебя, ИИ

Ты — опытный разработчик Telegram-ботов. Мой бот был сделан в Lovable. Теперь я переношу его к тебе, и **реализовать его заново, у себя, должен ты**. Lovable больше не используется.

У тебя есть:
1. **Подробное описание** бота и требования к доработке (разделы 1–14).
2. **Весь исходный код старой версии** (раздел 15, в конце). Это эталон логики: алгоритм поиска, оценка TON, проверка Fragment и t.me, тексты, ошибки. Повтори это поведение 1-в-1, а потом доработай по разделам 7–10.
3. Токен бота от @BotFather (я дам отдельно).

### Что поменять при переносе
- Старый код вызывал Bot API через **шлюз Lovable** (`connector-gateway.lovable.dev`, `LOVABLE_API_KEY`, `TELEGRAM_API_KEY`). Замени это на **прямые вызовы** `https://api.telegram.org/bot<BOT_TOKEN>/...` или на библиотеку (aiogram / grammY).
- База данных была **Supabase (Postgres)** через `supabaseAdmin`. Замени её на SQLite (или Postgres, если хостинг его даёт) с той же схемой.
- Старый бот работал через **webhook и cron Lovable**. Сделай **long polling** и встроенный планировщик (APScheduler / node-cron).
- Для входа в аккаунт Telegram старый код использовал GramJS через WebSocket (`ws-socket.server.ts`, `client.server.ts`) из-за ограничений хостинга. На обычном сервере это не нужно: используй **Telethon** (Python) или обычный TCP-клиент GramJS.
- Mini App (`mini-app.tsx`, `finder.functions.ts`, `index.tsx`) делай **вторым этапом и только по желанию** (раздел 9). Бот должен полностью работать и без него.

### Порядок работы
1. Прочитай весь гайд и весь код.
2. Задай мне не больше 3 вопросов, если без них нельзя (например, где я буду запускать бота). Если вопросов нет, сразу начинай.
3. Напиши проект **целиком**: каждый файл полностью, без «…здесь остальной код».
4. Пройди чек-лист из раздела 13 и отметь, что проверено.
5. Дай инструкцию по запуску на русском, по шагам, для новичка.

### Три обязательных требования владельца (не пропускай)
1. **Все тексты бота жирным курсивом**: `<b><i>…</i></b>`, `parse_mode=HTML`, с экранированием (раздел 7).
2. **Поиск `/find`:** сначала сообщение **«Ищу, это займёт до 20 секунд…»** с анимацией. Если юзы найдены, это сообщение **удаляется** и приходят карточки. Если не найдены, текст **меняется на «не найдено в пачке»** (раздел 8).
3. **Анимации и «красота»**: анимированная полоска поиска, `typing`, эффекты сообщений, стикер при сохранении, пошаговые статусы (раздел 8).

Все тексты бота — на **русском**.

---

## 1. Что это за бот (кратко)

**Five Letter Gem Hunter** — личный бот одного владельца. Он ищет **свободные Telegram-юзернеймы из 5 латинских букв**, которые можно забрать бесплатно и потом перепродать.

Подходит только юз, который:
- состоит **ровно из 5 латинских букв** `a–z`: без цифр, без `_`;
- **не занят** в Telegram;
- **не выставлен на Fragment** (нет аукциона, нет продажи, не продан);
- по оценке бота стоит **от 10 TON** при перепродаже (порог настраивается).

Найденный юз можно **«сохранить»**: бот создаёт **канал на аккаунте владельца** и ставит этот юз ему как публичную ссылку. Так юз закрепляется за владельцем.

Бот отвечает **только владельцу**: первый, кто нажал `/start`, становится владельцем навсегда. Всем остальным он отвечает: «Это личный бот, он отвечает только своему владельцу».

---

## 2. Рекомендуемый стек

Выбери **один** вариант и не смешивай.

**Вариант А (рекомендуется, проще всего хостить):**
- Python 3.11+
- `aiogram 3.x` — бот (Bot API)
- `Telethon` — действия от имени аккаунта владельца (проверка юза, создание канала)
- `aiohttp` / `httpx` — запросы к fragment.com и t.me
- `SQLite` через `aiosqlite` (или PostgreSQL, если хостинг его даёт)
- `APScheduler` — фоновый поиск по расписанию
- `python-dotenv` — секреты из `.env`

**Вариант Б:** Node.js 20+, `grammY`, `telegram` (GramJS), `better-sqlite3`, `node-cron`.

Режим работы: **long polling** для локального запуска и простого VPS. Webhook — по желанию, если хостинг даёт HTTPS. При webhook обязательно проверяй заголовок `X-Telegram-Bot-Api-Secret-Token`.

### Секреты (`.env`)
```
BOT_TOKEN=            # токен от @BotFather
TG_API_ID=            # с my.telegram.org → API development tools
TG_API_HASH=          # оттуда же
SESSION_SECRET=       # случайная строка 32+ символа, для шифрования сессии аккаунта
MIN_TON=10
```
> ⚠️ **Важно для владельца:** одного токена бота хватает для поиска и проверки. Но чтобы **создавать каналы и точно проверять юзы через аккаунт**, нужны `TG_API_ID` и `TG_API_HASH` с my.telegram.org, а потом вход в аккаунт по номеру телефона и коду. Боты сами каналы с юзами создавать не умеют, это может только пользовательский аккаунт.

---

## 3. База данных

Пять таблиц (это схема из оригинала, оставь её):

```sql
-- защита от повторной обработки одного и того же апдейта
CREATE TABLE telegram_updates (
  update_id   INTEGER PRIMARY KEY,
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- одна строка (id=1): владелец и настройки
CREATE TABLE owner_settings (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  owner_tg_id   INTEGER,             -- кто владелец (NULL = ещё никто)
  min_ton       INTEGER NOT NULL DEFAULT 10,
  words_only    INTEGER NOT NULL DEFAULT 0,  -- искать только реальные слова
  auto_enabled  INTEGER NOT NULL DEFAULT 0,  -- фоновый поиск
  updated_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO owner_settings (id) VALUES (1);

-- одна строка (id=1): сессия аккаунта владельца (зашифрованная)
CREATE TABLE tg_session (
  id              INTEGER PRIMARY KEY CHECK (id = 1),
  stage           TEXT NOT NULL DEFAULT 'none', -- none | code | password | ready
  session_enc     TEXT,
  phone           TEXT,
  phone_code_hash TEXT,
  updated_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO tg_session (id) VALUES (1);

-- все проверенные юзы (чтобы не проверять повторно)
CREATE TABLE username_checks (
  username     TEXT PRIMARY KEY,
  estimate_ton INTEGER NOT NULL,
  is_word      INTEGER NOT NULL DEFAULT 0,
  status       TEXT NOT NULL,          -- free | taken | fragment
  confirmed    INTEGER NOT NULL DEFAULT 0, -- подтверждено аккаунтом
  skipped      INTEGER NOT NULL DEFAULT 0, -- владелец нажал «Пропустить»
  checked_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_checks_status ON username_checks (status, checked_at DESC);

-- сохранённые юзы (созданные каналы)
CREATE TABLE saved_usernames (
  username     TEXT PRIMARY KEY,
  channel_id   TEXT NOT NULL,
  link         TEXT NOT NULL,         -- https://t.me/<username>
  estimate_ton INTEGER,
  created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

Сессию аккаунта храни **только в зашифрованном виде** (AES-GCM, ключ берётся из `SESSION_SECRET`).

---

## 4. Алгоритм поиска (сердце бота)

### 4.1. Правило юза
```
валидный юз = /^[a-z]{5}$/
нормализация: убрать пробелы и ведущий @, привести к нижнему регистру
```

### 4.2. Генерация кандидатов
Кандидаты берутся из двух источников:
1. **Словарь реальных английских слов из 5 букв**, отсортированный по популярности (самые частые сверху). Сделай список на 1500–3000 слов: `house`, `money`, `light`, `music`, `dream`, `smart` и т. п. Брать только слова ровно `[a-z]{5}`.
2. **«Брендовые» выдуманные имена** по шаблонам согласных и гласных:
   - гласные: `aeiou`
   - согласные (с весом частых): `bdfghklmnprstvbdlmnrst`
   - шаблоны: `cvcvc` (×2 веса), `vcvcv`, `cvccv`, `cvvcv`, `cvcvv`

В одной пачке: примерно **1/3 слов и 2/3 брендовых**. Если включено «только слова», берутся только слова. Кандидаты ниже порога `min_ton` отбрасываются. Уже проверенные раньше (есть в `username_checks`) тоже отбрасываются.

### 4.3. Оценка стоимости в TON (`estimate_ton`)
```
если юз есть в словаре (rank = позиция, 0 = самое частое):
    ton = round(150 - 110 * rank / len(словаря))      → is_word = true
иначе:
    если все 5 букв одинаковые (aaaaa): ton = 80
    shape = буквы → 'v' (гласная) / 'c' (согласная)
    cvcvc или vcvcv                    → 14
    cvccv, cvvcv, cvcvv, vccvc         → 11
    есть 'ccc' или 'vvv' или нет гласных → 2
    иначе                              → 7
    ton -= 4 × (кол-во редких букв из 'qxzjw')
    палиндром (abcba)                  → +6
    всего 2 разные буквы (lolol)       → +6
    есть двойная буква подряд и shape ≠ cvccv → -2
    ton = max(1, ton)
```

### 4.4. Проверка одного юза (строго по порядку)
1. **Fragment:** `GET https://fragment.com/username/<name>` **без следования редиректам** и с нормальным браузерным `User-Agent`.
   - ответ `3xx` (редирект на поиск) → на Fragment **нет**, идём дальше;
   - ответ `200` → юз **есть** на Fragment. Статус возьми из HTML: элемент с классом `tm-section-header-status` (On auction / For sale / Sold / Taken). Результат: `fragment`;
   - любой другой код → **ошибка, не угадывай**. Такой результат не сохраняй.
2. **t.me:** `GET https://t.me/<name>`. Если в HTML есть `tgme_page_title`, значит юз **занят** → `taken`.
3. **Аккаунт владельца** (если подключён): Telethon `account.CheckUsername(username)`.
   - `True` → `free`, `confirmed = true`;
   - `False` → `taken`;
   - ошибка `USERNAME_PURCHASE_AVAILABLE` → `fragment`.
   Если аккаунт не подключён, результат `free`, `confirmed = false`, и в тексте пишется, что точная проверка появится после подключения аккаунта.
4. Сохрани результат в `username_checks` (upsert по `username`).

### 4.5. Одна «пачка» поиска (`run_search`)
- Цель: найти `want = 5` свободных, сделать не больше `max_checks = 12` проверок, уложиться в **18 секунд**.
- До 4 раундов: в каждом взять 24 свежих кандидата и проверять по одному, пока не выполнено одно из условий выше.
- Если Telegram вернул `FLOOD_WAIT`: запомнить предупреждение («Telegram просит подождать N мин.») и **дальше проверять без аккаунта**, не долбить Telegram.
- Между запросами к fragment/t.me делай паузу 150–300 мс.
- Вернуть: `found` (список), `checked` (сколько проверено), `warning`.

### 4.6. «Сохранить» юз (создать канал)
1. Если юз уже в `saved_usernames`, просто вернуть ссылку.
2. Telethon: `channels.CreateChannel(title=username, about="", broadcast=True)`.
3. `channels.UpdateUsername(channel, username)`.
4. Если поставить юз не удалось, **удалить только что созданный канал** (`channels.DeleteChannel`), чтобы не оставлять мусор.
5. Записать в `saved_usernames`, а в `username_checks` поставить `status = taken`.

### 4.7. Фоновый поиск
- Если `auto_enabled = 1`, раз в **N минут** (по умолчанию 10; настраивается) запускается пачка с `want = 3`, `max_checks = 10`.
- Владельцу пишем **только если что-то нашли**. Пустые пачки не спамят.
- Не запускай новую пачку, пока не закончилась предыдущая (замок/флаг).

---

## 5. Команды бота

| Команда | Что делает |
|---|---|
| `/start` | Приветствие, назначение владельца (только первый раз), регистрация меню команд |
| `/find` | Одна пачка поиска с анимацией (раздел 8) |
| `/check слово` | Проверить один юз |
| `/save слово` | Создать канал и поставить юз |
| `/saved` | Список сохранённых юзов |
| `/auto` | Включить фоновый поиск |
| `/stop` | Выключить фоновый поиск |
| `/account` | Подключение аккаунта Telegram (номер → код → облачный пароль) |
| `/settings` | **Новое:** порог TON, «только слова», интервал автопоиска (кнопками) |
| `/stats` | **Новое:** сколько проверено, найдено, сохранено, сколько на Fragment |
| `/help` | Список команд |

При `/start` вызови `setMyCommands` с описаниями на русском.

### Кнопки под найденным юзом
`[💎 Сохранить]` `[⏭ Пропустить]` `[🔗 Открыть t.me]` (последняя — url-кнопка на `https://t.me/<name>`)

- **Сохранить:** `answerCallbackQuery("Создаю канал…")`, потом **редактировать это же сообщение** на результат.
- **Пропустить:** пометить `skipped = 1`, отредактировать сообщение на «@name пропущен».
- Защита от двойного нажатия: пока идёт создание канала, повторный клик отвечает «Уже создаю…».

### Подключение аккаунта (`/account`) — диалог через FSM
1. Бот: «Отправьте номер телефона в формате +79991234567».
2. `auth.SendCode` → сохранить `phone_code_hash`, `stage = code`.
3. Бот: «Введите код из Telegram. **Пишите его с пробелами или дефисами** (1-2-3-4-5), иначе Telegram аннулирует код». Это обязательно: если отправить код целиком в чат, Telegram его заблокирует.
4. `auth.SignIn`. Если нужен 2FA → `stage = password`, спросить облачный пароль, `auth.CheckPassword`.
5. `stage = ready`. Сообщение с кодом и паролем **удалить из чата** сразу после чтения.
6. Кнопка «Отключить аккаунт» → `auth.LogOut`, очистить сессию.

---

## 6. Понятные тексты ошибок Telegram

| Код | Текст для владельца |
|---|---|
| `FLOOD_WAIT_X` | Telegram просит подождать N мин. перед следующей попыткой. |
| `PHONE_NUMBER_INVALID` | Неверный номер телефона. Укажите его в формате +79991234567. |
| `PHONE_CODE_INVALID` | Неверный код. Проверьте и введите ещё раз. |
| `PHONE_CODE_EXPIRED` | Код устарел. Запросите новый. |
| `PASSWORD_HASH_INVALID` | Неверный облачный пароль. |
| `API_ID_INVALID` | Telegram не принял API ID и API hash. Проверьте их на my.telegram.org. |
| `CHANNELS_ADMIN_PUBLIC_TOO_MUCH` | На аккаунте достигнут лимит публичных каналов. Освободите один из старых юзов. |
| `CHANNELS_TOO_MUCH` | На аккаунте слишком много каналов. Удалите лишние. |
| `USERNAME_OCCUPIED` | Этот юз уже кто-то занял. |
| `USERNAME_INVALID` | Telegram не разрешает такой юз. |
| `USERNAME_PURCHASE_AVAILABLE` | Этот юз продаётся на Fragment, занять его бесплатно нельзя. |
| `AUTH_KEY_UNREGISTERED` / `SESSION_REVOKED` | Сеанс Telegram завершён. Подключите аккаунт заново. |
| другое | Telegram вернул ошибку: КОД |

Любая непойманная ошибка: в лог, а владельцу «Что-то пошло не так. Попробуйте ещё раз.» Бот **никогда не должен падать** из-за одного апдейта.

---

## 7. ✨ Оформление: ВСЕ тексты жирным курсивом

**Правило без исключений:** каждый текст, который бот отправляет или редактирует (сообщения, подписи, ответы на ошибки, списки), оформлен **жирным курсивом**.

### Как сделать
- `parse_mode = "HTML"` везде.
- Обернуть весь текст в `<b><i> … </i></b>`.
- **Обязательно экранировать** пользовательские данные и любые подставляемые значения (`&`, `<`, `>`) через `html.escape`, иначе Telegram вернёт ошибку `can't parse entities`.
- Ссылки внутри тоже жирные и курсивные: `<b><i><a href="https://t.me/belto">@belto</a></i></b>`.
- Отключить превью ссылок: `link_preview_options = {is_disabled: true}`.

### Единая функция (сделай её и используй везде)
```python
from html import escape

def bi(text: str) -> str:
    """Весь текст бота — жирный курсив. Подставляемые значения экранируй ДО вызова через escape()."""
    return f"<b><i>{text}</i></b>"
```
Построчно, если в сообщении есть ссылки и списки:
```python
def bi_lines(*lines: str) -> str:
    return "\n".join(f"<b><i>{l}</i></b>" if l else "" for l in lines)
```

Обёртка над отправкой, чтобы никто случайно не отправил «голый» текст:
```python
async def say(chat_id, text, **kw):
    return await bot.send_message(chat_id, bi(text), parse_mode="HTML",
                                  link_preview_options=LinkPreviewOptions(is_disabled=True), **kw)

async def edit(chat_id, message_id, text, **kw):
    try:
        return await bot.edit_message_text(bi(text), chat_id=chat_id, message_id=message_id,
                                           parse_mode="HTML", **kw)
    except TelegramBadRequest as e:
        if "message is not modified" in str(e):
            return None
        raise
```
> Тексты кнопок форматирование не поддерживают. Для них используй эмодзи.

### Примеры итоговых текстов
**Приветствие (`/start`):**
```
👋 Привет! Я ищу свободные юзы из 5 букв без цифр,
которых нет на Fragment, с оценкой от 10 TON.

🔎 /find — найти свободные юзы
🔍 /check слово — проверить один юз
💎 /save слово — создать канал и поставить юз
📦 /saved — сохранённые юзы
🤖 /auto — включить фоновый поиск
⏸ /stop — выключить фоновый поиск
👤 /account — аккаунт Telegram
⚙️ /settings — настройки
📊 /stats — статистика
❓ /help — этот список
```
(всё целиком в `<b><i>`)

**Карточка найденного юза:**
```
💎 @belto
💰 ≈ 14 TON · сочетание
✅ Свободен, на Fragment его нет
```
Если аккаунт не подключён, добавить строку: `⚠️ Точная проверка появится после подключения аккаунта`.

---

## 8. 🎬 Поиск `/find`: точное поведение и анимация

Это **обязательное требование владельца**, сделать ровно так:

1. Владелец пишет `/find`.
2. Бот **сразу** отправляет статус-сообщение (жирным курсивом):
   **_Ищу, это займёт до 20 секунд…_**
   и запоминает его `message_id`.
3. Пока идёт поиск, это сообщение **анимируется** (см. ниже), а бот шлёт `sendChatAction("typing")` каждые 4 секунды.
4. Поиск закончился:
   - **Юзы найдены** → статус-сообщение **удаляется** (`deleteMessage`), а следом приходят карточки найденных юзов, каждая со своими кнопками;
   - **Юзы не найдены** → статус-сообщение **редактируется** на текст:
     **_не найдено в пачке_**
     (жирный курсив; можно добавить кнопку `[🔄 Искать ещё]`, она запускает `/find` заново);
   - **Ошибка** → статус-сообщение редактируется на «Что-то пошло не так. Попробуйте ещё раз.»
5. Если было предупреждение (`FLOOD_WAIT`), отправить его отдельным сообщением.
6. Если владелец нажал `/find`, пока предыдущий поиск ещё идёт, ответить «Поиск уже идёт, подождите…» и второй не запускать.

### Анимация статус-сообщения
Редактируй сообщение по кадрам, **не чаще 1 раза в 1,5 секунды** (лимит Telegram на редактирование, иначе `429 Too Many Requests`):

```
Ищу, это займёт до 20 секунд…
🔎 ▰▱▱▱▱▱  проверено 0

Ищу, это займёт до 20 секунд…
🔍 ▰▰▱▱▱▱  проверено 3

Ищу, это займёт до 20 секунд…
🔎 ▰▰▰▱▱▱  проверено 5
...
```
- Полоска растёт по прошедшему времени из 18 секунд, а счётчик берёт реальное число проверок из поиска (через общий объект прогресса или колбэк).
- Лупа чередуется 🔎 / 🔍, чтобы было движение.
- Анимация живёт в отдельной задаче (`asyncio.create_task`). В `finally` она **обязательно отменяется** до удаления или редактирования статуса, иначе кадр может перезаписать финальный текст.
- Ошибку `message is not modified` молча игнорировать.

```python
async def animate(chat_id, msg_id, progress, stop: asyncio.Event):
    frames = ["🔎", "🔍"]
    i, start = 0, time.monotonic()
    while not stop.is_set():
        filled = min(6, int((time.monotonic() - start) / 18 * 6) + 1)
        bar = "▰" * filled + "▱" * (6 - filled)
        await edit(chat_id, msg_id,
                   f"Ищу, это займёт до 20 секунд…\n{frames[i % 2]} {bar}  проверено {progress.checked}")
        i += 1
        try:
            await asyncio.wait_for(stop.wait(), timeout=1.5)
        except asyncio.TimeoutError:
            pass
```

### Дополнительные анимации («по красоте»)
- **Эффект сообщения при находке.** Карточку найденного юза в личном чате отправляй с `message_effect_id` (Bot API 7.4+), например 🎉 `5046509860389126442` или 🔥 `5104841245755180586`. Эффекты работают **только в личных чатах**. Если Telegram вернёт ошибку на эффект, повтори отправку без него. ID эффектов проверь в документации и при тестах.
- **Стикер-анимация при сохранении.** После успешного создания канала отправь анимированный стикер (например 🎉 из стандартного набора) или анимированный эмодзи `🎉` отдельным сообщением: Telegram проигрывает его крупно.
- **Кнопка «Сохранить» в процессе.** После нажатия сразу отредактируй сообщение: «⏳ Создаю канал @name…», потом финальный текст «✅ @name сохранён: ссылка».
- **`sendChatAction`** (`typing`) во время любой долгой операции: `/check`, `/save`, `/find`.
- **Спойлер для оценки** (по желанию): `<tg-spoiler>≈ 14 TON</tg-spoiler>`, тоже внутри `<b><i>`.
- Не перебарщивай: никаких анимаций, которые шлют много сообщений и засоряют чат.

### Поведение остальных команд в том же стиле
- `/check слово`: статус «Проверяю @слово…» (жирный курсив), потом **редактирование этого же сообщения** на карточку результата. Кнопки показываются, только если юз свободен.
- `/save слово`: статус «⏳ Создаю канал…», потом редактирование на результат.
- Неверный ввод: «Напишите юз из 5 латинских букв без цифр, например: /check belto».
- Фоновый поиск: карточки с эффектом 🎉 и заголовком «🤖 Фоновый поиск нашёл:».

---

## 9. Mini App (по желанию, второй этап)

В оригинале была кнопка меню **«Поиск»** (`setChatMenuButton` с `web_app`), которая открывала мини-приложение. В нём три вкладки: «Найденные», «Сохранённые», «Аккаунт».

Стиль: **минимализм как у системных приложений Apple**. Системный шрифт, крупные жирные заголовки, белые скруглённые группы на светло-сером фоне (в тёмной теме чёрный и тёмно-серый), синий акцент, тонкие разделители, никаких украшений.

Безопасность: каждое обращение мини-приложения к серверу проверяет `initData` по HMAC с токеном бота и сверяет `user.id` с владельцем.

Если хостинга с HTTPS нет, **пропусти этот раздел**: бот полностью работает и без мини-приложения.

---

## 10. Что исправить по сравнению со старой версией

1. **Тексты не жирные и без курсива.** Теперь везде `<b><i>` (раздел 7).
2. **Статус «Ищу…» оставался висеть в чате.** Теперь он удаляется при находке или меняется на «не найдено в пачке» (раздел 8).
3. **Несоответствие интервала:** `/auto` писал «проверяю раз в час», а по задумке поиск шёл каждую минуту. Сделай интервал настройкой в `/settings` (1 / 5 / 10 / 30 / 60 мин) и пиши в ответе **реальное** значение.
4. **Нет защиты от параллельных поисков.** Добавь замок для `/find` и фонового поиска.
5. **Нет экранирования HTML.** Добавь `escape()` для всего подставляемого.
6. **Неизвестная команда:** раньше просто показывался список. Теперь «🤷 Не знаю такой команды» + список.
7. **Обычный текст без `/`:** показывать короткую подсказку, а не весь список команд. Исключение — шаги диалога `/account`.
8. **Повторы апдейтов:** храни `update_id` в `telegram_updates` и пропускай дубликаты. Чисти старше 7 дней.
9. **Двойные нажатия на кнопки:** см. раздел 5.
10. **Режим «секретаря»** (был в планах владельца): владелец пишет `.user` в любом своём чате, и аккаунт отправляет туда список свободных юзов; `.user слово` проверяет один юз. Делается через Telethon-обработчик **исходящих сообщений владельца** (`events.NewMessage(outgoing=True, pattern=r'^\.user')`): сообщение с командой редактируется на результат. Реагировать **только** на сообщения самого владельца.

---

## 11. Структура проекта (вариант на Python)

```
bot/
├─ main.py              # запуск: бот + планировщик + Telethon
├─ config.py            # чтение .env
├─ db.py                # SQLite, создание таблиц, запросы
├─ texts.py             # ВСЕ тексты бота + функции bi(), bi_lines()
├─ keyboards.py         # инлайн-кнопки
├─ finder/
│  ├─ words.py          # словарь 5-буквенных слов по популярности
│  ├─ candidates.py     # валидация, оценка TON, генерация кандидатов
│  ├─ pages.py          # разбор ответов fragment.com и t.me
│  ├─ search.py         # check_one, run_search, check_single, save_username
│  └─ account.py        # Telethon: вход, CheckUsername, создание канала, ошибки
├─ handlers/
│  ├─ commands.py       # /start /help /find /check /save /saved /auto /stop /stats
│  ├─ settings.py       # /settings
│  ├─ account.py        # FSM подключения аккаунта
│  └─ callbacks.py      # кнопки Сохранить / Пропустить / Искать ещё
├─ middlewares/owner.py # пропускает только владельца
├─ scheduler.py         # фоновый поиск
├─ tests/               # тесты оценки TON, валидации, разбора страниц
├─ requirements.txt
├─ .env.example
└─ README.md
```

Все тексты лежат **только в `texts.py`**, чтобы их легко было править.

---

## 12. Что ты должен выдать в конце

1. Полный код всех файлов.
2. `requirements.txt` с версиями.
3. `.env.example` без реальных значений.
4. `README.md` на русском:
   - как получить `TG_API_ID`/`TG_API_HASH` на my.telegram.org;
   - как установить и запустить локально (`python -m venv`, `pip install -r requirements.txt`, `python main.py`);
   - как запустить на VPS 24/7 (systemd или Docker) и на бесплатных хостингах;
   - как подключить аккаунт через `/account`.
5. Тесты для `estimate_ton`, `is_valid_username`, `parse_fragment`, `tme_looks_free`.

---

## 13. Чек-лист перед сдачей

- [ ] Все сообщения бота отображаются **жирным курсивом**, включая ошибки и списки.
- [ ] `/find` показывает «Ищу, это займёт до 20 секунд…» с анимацией полоски и счётчика.
- [ ] Если юзы найдены, статус **удаляется** и приходят карточки.
- [ ] Если не найдены, статус меняется на **«не найдено в пачке»**.
- [ ] Повторный `/find` во время поиска не запускает второй поиск.
- [ ] Анимация не перезаписывает финальный текст и не ловит 429.
- [ ] Посторонний пользователь получает только «Это личный бот…».
- [ ] `/check belto` работает; `/check bel1o` выдаёт подсказку.
- [ ] Fragment: редирект = нет на Fragment; 200 = есть; иное = ошибка, не сохраняется.
- [ ] «Сохранить» создаёт канал и ставит юз; при неудаче канал удаляется.
- [ ] Подключение аккаунта: номер → код (с дефисами) → пароль; сообщения с кодом и паролем удаляются.
- [ ] `FLOOD_WAIT` не роняет поиск, показывается понятное предупреждение.
- [ ] Фоновый поиск пишет только при находке, интервал из `/settings`.
- [ ] Токен и ключи только в `.env`, в коде их нет, `.env` в `.gitignore`.
- [ ] Бот не падает при любой ошибке в одном апдейте.

---

## 14. Важные ограничения (честно)

- Оценка в TON **примерная**, это эвристика, а не рыночная цена.
- Fragment и t.me могут поменять вёрстку. Тогда поправь `pages.py` (классы `tm-section-header-status` и `tgme_page_title`).
- У Telegram есть лимит публичных каналов на аккаунт (обычно около 10 без Premium). Когда он кончится, сохранять новые юзы не получится, пока не освободишь старые.
- Слишком частые проверки через аккаунт приводят к `FLOOD_WAIT`. Не уменьшай паузы и не ставь автопоиск чаще раза в минуту.

---

## 15. Исходный код старой версии (эталон логики)

Код на TypeScript (TanStack Start + Supabase + GramJS). Остальные файлы старого проекта — это стандартные UI-компоненты и служебные настройки, для бота они не нужны.

### `drizzle/migrations/0000_username_finder_tables.sql`
_Схема базы данных_

````sql
CREATE TABLE public.telegram_updates (
  update_id bigint PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.telegram_updates TO service_role;
ALTER TABLE public.telegram_updates ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.owner_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  owner_tg_id bigint,
  bot_id bigint,
  bot_username text,
  app_url text,
  min_ton integer NOT NULL DEFAULT 10,
  words_only boolean NOT NULL DEFAULT false,
  auto_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.owner_settings TO service_role;
ALTER TABLE public.owner_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.owner_settings (id) VALUES (1);

CREATE TABLE public.tg_session (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  stage text NOT NULL DEFAULT 'none',
  session_enc text,
  phone text,
  phone_code_hash text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.tg_session TO service_role;
ALTER TABLE public.tg_session ENABLE ROW LEVEL SECURITY;
INSERT INTO public.tg_session (id) VALUES (1);

CREATE TABLE public.username_checks (
  username text PRIMARY KEY,
  estimate_ton integer NOT NULL,
  is_word boolean NOT NULL DEFAULT false,
  status text NOT NULL,
  confirmed boolean NOT NULL DEFAULT false,
  skipped boolean NOT NULL DEFAULT false,
  checked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_username_checks_status ON public.username_checks (status, checked_at DESC);
GRANT ALL ON public.username_checks TO service_role;
ALTER TABLE public.username_checks ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.saved_usernames (
  username text PRIMARY KEY,
  channel_id text NOT NULL,
  link text NOT NULL,
  estimate_ton integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.saved_usernames TO service_role;
ALTER TABLE public.saved_usernames ENABLE ROW LEVEL SECURITY;
````

### `src/lib/finder/bot.server.ts`
_Бот: команды, кнопки, владелец, фоновый поиск_

````ts
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { accountConfigured, accountStatus } from "./account.server";
import { botCall } from "./bot-api.server";
import { isValidUsername, normalizeUsername } from "./candidates";
import {
  checkSingle,
  listSaved,
  runSearch,
  saveUsername,
  skipUsername,
  type CheckResult,
} from "./search.server";
import { getSettings, updateSettings, type Settings } from "./store.server";

export type TgUpdate = {
  update_id: number;
  message?: { chat: { id: number }; from?: { id: number }; text?: string };
  callback_query?: {
    id: string;
    from: { id: number };
    data?: string;
    message?: { chat: { id: number }; message_id: number };
  };
};

const HELP = [
  "<b>Команды</b>",
  "/find — найти свободные юзы",
  "/check слово — проверить один юз",
  "/save слово — создать канал и поставить на него юз",
  "/saved — сохранённые юзы",
  "/auto — включить фоновый поиск",
  "/stop — выключить фоновый поиск",
  "/account — подключение аккаунта Telegram",
  "/help — этот список",
].join("\n");

const COMMANDS = [
  { command: "find", description: "Найти свободные юзы" },
  { command: "check", description: "Проверить один юз" },
  { command: "save", description: "Создать канал с юзом" },
  { command: "saved", description: "Сохранённые юзы" },
  { command: "auto", description: "Включить фоновый поиск" },
  { command: "stop", description: "Выключить фоновый поиск" },
  { command: "account", description: "Аккаунт Telegram" },
  { command: "help", description: "Список команд" },
];

type Markup = { inline_keyboard: object[][] };

async function send(chatId: number, text: string, markup?: Markup) {
  await botCall("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(markup ? { reply_markup: markup } : {}),
  });
}

export function resultText(result: CheckResult): string {
  const kind = result.isWord ? "слово" : "сочетание";
  const lines = [`<b>@${result.username}</b> — около ${result.ton} TON (${kind})`];
  if (result.status === "free") {
    lines.push("Свободен, на Fragment его нет.");
    if (!result.confirmed) lines.push("Точная проверка появится после подключения аккаунта.");
  } else {
    lines.push(result.note);
  }
  return lines.join("\n");
}

function resultButtons(username: string): Markup {
  return {
    inline_keyboard: [
      [
        { text: "Сохранить", callback_data: `save:${username}` },
        { text: "Пропустить", callback_data: `skip:${username}` },
      ],
    ],
  };
}

export async function sendResults(chatId: number, results: CheckResult[]) {
  for (const result of results) {
    await send(chatId, resultText(result), resultButtons(result.username));
  }
}

/** The first person to send /start becomes the owner; afterwards nobody else can. */
async function claimOwner(userId: number): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("owner_settings")
    .update({ owner_tg_id: userId })
    .eq("id", 1)
    .is("owner_tg_id", null)
    .select("id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}

async function isNewUpdate(updateId: number): Promise<boolean> {
  const { error } = await supabaseAdmin.from("telegram_updates").insert({ update_id: updateId });
  if (!error) return true;
  if (error.code === "23505") return false;
  throw new Error(error.message);
}

async function handleCommand(chatId: number, text: string, settings: Settings, appUrl: string) {
  const [rawCommand = "", ...rest] = text.trim().split(/\s+/);
  const command = rawCommand.split("@")[0]?.toLowerCase() ?? "";
  const arg = normalizeUsername(rest[0] ?? "");
  const openApp = (label: string, tab?: string): Markup => ({
    inline_keyboard: [[{ text: label, web_app: { url: tab ? `${appUrl}/?tab=${tab}` : appUrl } }]],
  });

  switch (command) {
    case "/start": {
      await botCall("setMyCommands", { commands: COMMANDS });
      await botCall("setChatMenuButton", {
        chat_id: chatId,
        menu_button: { type: "web_app", text: "Поиск", web_app: { url: appUrl } },
      });
      await send(
        chatId,
        "Привет! Я ищу свободные юзы из 5 букв без цифр, которых нет на Fragment, с оценкой от " +
          `${settings.min_ton} TON.\n\n${HELP}`,
        openApp("Открыть поиск"),
      );
      return;
    }
    case "/help":
      await send(chatId, HELP);
      return;
    case "/find": {
      await send(chatId, "Ищу, это займёт до 20 секунд…");
      const outcome = await runSearch({ minTon: settings.min_ton, wordsOnly: settings.words_only });
      if (outcome.warning) await send(chatId, outcome.warning);
      if (outcome.found.length === 0) {
        await send(chatId, `В этой пачке свободных нет (проверено: ${outcome.checked}). Отправьте /find ещё раз.`);
        return;
      }
      await sendResults(chatId, outcome.found);
      return;
    }
    case "/check": {
      if (!isValidUsername(arg)) {
        await send(chatId, "Напишите юз из 5 латинских букв без цифр, например: /check belto");
        return;
      }
      const result = await checkSingle(arg);
      await send(chatId, resultText(result), result.status === "free" ? resultButtons(arg) : undefined);
      return;
    }
    case "/save": {
      if (!isValidUsername(arg)) {
        await send(chatId, "Напишите юз из 5 латинских букв без цифр, например: /save belto");
        return;
      }
      const saved = await saveUsername(arg);
      await send(chatId, saved.ok ? `Готово: канал создан, юз закреплён — ${saved.link}` : saved.error);
      return;
    }
    case "/saved": {
      const saved = await listSaved();
      await send(
        chatId,
        saved.length === 0
          ? "Сохранённых юзов пока нет."
          : ["<b>Сохранённые юзы</b>", ...saved.map((row) => `@${row.username} — ${row.link}`)].join("\n"),
      );
      return;
    }
    case "/auto":
      await updateSettings({ auto_enabled: true });
      await send(chatId, "Фоновый поиск включён. Проверяю новую пачку раз в час и пишу, когда нахожу свободный юз.");
      return;
    case "/stop":
      await updateSettings({ auto_enabled: false });
      await send(chatId, "Фоновый поиск выключен.");
      return;
    case "/account": {
      const status = await accountStatus();
      const line = !accountConfigured()
        ? "Аккаунт ещё нельзя подключить: не добавлены API ID и API hash."
        : status.stage === "ready"
          ? `Аккаунт подключён${status.phone ? ` (${status.phone})` : ""}.`
          : "Аккаунт не подключён.";
      await send(chatId, line, openApp("Открыть настройки аккаунта", "account"));
      return;
    }
    default:
      await send(chatId, `Не знаю такой команды.\n\n${HELP}`);
  }
}

export async function handleUpdate(update: TgUpdate, origin: string) {
  if (!(await isNewUpdate(update.update_id))) return;

  const fromId = update.message?.from?.id ?? update.callback_query?.from.id;
  const chatId = update.message?.chat.id ?? update.callback_query?.message?.chat.id;
  if (!fromId || !chatId) return;

  let settings = await getSettings();
  if (!settings.owner_tg_id && update.message?.text?.startsWith("/start")) {
    if (await claimOwner(fromId)) settings = await getSettings();
  }
  if (settings.owner_tg_id !== fromId) {
    if (update.callback_query) {
      await botCall("answerCallbackQuery", { callback_query_id: update.callback_query.id });
    } else {
      await send(chatId, "Это личный бот, он отвечает только своему владельцу.");
    }
    return;
  }
  const appUrl = settings.app_url ?? origin;

  try {
    if (update.callback_query) {
      const query = update.callback_query;
      const [action = "", rawName = ""] = (query.data ?? "").split(":");
      const username = normalizeUsername(rawName);
      const messageId = query.message?.message_id;
      await botCall("answerCallbackQuery", {
        callback_query_id: query.id,
        text: action === "save" ? "Создаю канал…" : "Пропущен",
      });
      if (!isValidUsername(username) || !messageId) return;
      let text: string;
      if (action === "save") {
        const saved = await saveUsername(username);
        text = saved.ok ? `<b>@${username}</b> сохранён: ${saved.link}` : `<b>@${username}</b>: ${saved.error}`;
      } else {
        await skipUsername(username);
        text = `<b>@${username}</b> пропущен.`;
      }
      await botCall("editMessageText", {
        chat_id: chatId,
        message_id: messageId,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
      });
      return;
    }
    const text = update.message?.text;
    if (text?.startsWith("/")) await handleCommand(chatId, text, settings, appUrl);
    else await send(chatId, HELP);
  } catch (error) {
    console.error("Bot update failed", error);
    await send(chatId, "Что-то пошло не так. Попробуйте ещё раз.");
  }
}

/** One background batch; tells the owner only when something free was found. */
export async function runAutoSearch(): Promise<{ ran: boolean; found: number }> {
  const settings = await getSettings();
  if (!settings.auto_enabled || !settings.owner_tg_id) return { ran: false, found: 0 };
  const outcome = await runSearch({
    minTon: settings.min_ton,
    wordsOnly: settings.words_only,
    want: 3,
    maxChecks: 10,
  });
  await sendResults(settings.owner_tg_id, outcome.found);
  return { ran: true, found: outcome.found.length };
}
````

### `src/lib/finder/search.server.ts`
_Поиск: проверка Fragment и t.me, пачка, сохранение_

````ts
import type { TelegramClient } from "telegram";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  checkOnAccount,
  createChannelWithUsername,
  describeTgError,
  tgErrorCode,
  withAccount,
} from "./account.server";
import { estimateTon, isValidUsername, pickCandidates, type Candidate } from "./candidates";
import { parseFragment, tmeLooksFree } from "./pages";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

export type CheckStatus = "free" | "taken" | "fragment";
export type CheckResult = {
  username: string;
  ton: number;
  isWord: boolean;
  status: CheckStatus;
  /** true when the owner's own account confirmed the name can be taken */
  confirmed: boolean;
  note: string;
};

async function checkOne(candidate: Candidate, client: TelegramClient | null): Promise<CheckResult> {
  const base = { username: candidate.username, ton: candidate.ton, isWord: candidate.isWord };

  const fragmentRes = await fetch(`https://fragment.com/username/${candidate.username}`, {
    redirect: "manual",
    headers: { "User-Agent": UA },
  });
  if (fragmentRes.status !== 200 && (fragmentRes.status < 300 || fragmentRes.status >= 400)) {
    // Never guess: an unexpected answer must not be remembered as a verdict.
    throw new Error(`Fragment answered ${fragmentRes.status} for ${candidate.username}`);
  }
  const fragment = parseFragment(
    fragmentRes.status,
    fragmentRes.status === 200 ? await fragmentRes.text() : "",
  );
  if (fragment.onFragment) {
    return { ...base, status: "fragment", confirmed: true, note: `Fragment: ${fragment.label}` };
  }

  const tmeRes = await fetch(`https://t.me/${candidate.username}`, { headers: { "User-Agent": UA } });
  if (!tmeRes.ok || !tmeLooksFree(await tmeRes.text())) {
    return { ...base, status: "taken", confirmed: true, note: "Занят в Telegram" };
  }

  if (!client) return { ...base, status: "free", confirmed: false, note: "Свободен" };
  const verdict = await checkOnAccount(client, candidate.username);
  if (verdict === "free") return { ...base, status: "free", confirmed: true, note: "Свободен" };
  return {
    ...base,
    status: verdict,
    confirmed: true,
    note: verdict === "fragment" ? "Продаётся на Fragment" : "Занят в Telegram",
  };
}

async function remember(results: CheckResult[]) {
  if (results.length === 0) return;
  const { error } = await supabaseAdmin.from("username_checks").upsert(
    results.map((r) => ({
      username: r.username,
      estimate_ton: r.ton,
      is_word: r.isWord,
      status: r.status,
      confirmed: r.confirmed,
      skipped: false,
      checked_at: new Date().toISOString(),
    })),
    { onConflict: "username" },
  );
  if (error) console.error("Saving checks failed", error.message);
}

async function unseen(candidates: Candidate[]): Promise<Candidate[]> {
  if (candidates.length === 0) return [];
  const { data, error } = await supabaseAdmin
    .from("username_checks")
    .select("username")
    .in("username", candidates.map((c) => c.username));
  if (error) throw new Error(error.message);
  const known = new Set(data.map((row) => row.username));
  return candidates.filter((c) => !known.has(c.username));
}

export type SearchOutcome = { found: CheckResult[]; checked: number; warning: string | null };

/** One small batch: stops at `want` free names, `maxChecks` lookups or the time budget. */
export async function runSearch(opts: {
  minTon: number;
  wordsOnly: boolean;
  want?: number;
  maxChecks?: number;
  budgetMs?: number;
}): Promise<SearchOutcome> {
  const want = opts.want ?? 5;
  const maxChecks = opts.maxChecks ?? 12;
  const deadline = Date.now() + (opts.budgetMs ?? 18_000);
  const found: CheckResult[] = [];
  let checked = 0;
  let warning: string | null = null;

  const work = async (client: TelegramClient | null) => {
    let accountClient = client;
    for (let round = 0; round < 4; round++) {
      if (found.length >= want || checked >= maxChecks || Date.now() > deadline) break;
      const fresh = await unseen(
        pickCandidates({ count: 24, minTon: opts.minTon, wordsOnly: opts.wordsOnly, rand: Math.random }),
      );
      const done: CheckResult[] = [];
      for (const candidate of fresh) {
        if (found.length >= want || checked >= maxChecks || Date.now() > deadline) break;
        try {
          const result = await checkOne(candidate, accountClient);
          checked++;
          done.push(result);
          if (result.status === "free") found.push(result);
        } catch (error) {
          if (tgErrorCode(error).startsWith("FLOOD")) {
            // Keep searching without the account check rather than hammering Telegram.
            warning = describeTgError(error);
            accountClient = null;
          } else {
            console.error(`Check failed for ${candidate.username}`, error);
          }
        }
      }
      await remember(done);
    }
  };

  let usedAccount: boolean;
  try {
    usedAccount = (await withAccount(async (client) => (await work(client), true))) ?? false;
  } catch (error) {
    warning = describeTgError(error);
    usedAccount = false;
  }
  if (!usedAccount && found.length === 0 && checked === 0) await work(null);
  return { found, checked, warning };
}

/** Checks one name the owner typed. */
export async function checkSingle(username: string): Promise<CheckResult> {
  if (!isValidUsername(username)) throw new Error("INVALID_USERNAME");
  const est = estimateTon(username);
  const candidate: Candidate = { username, ton: est.ton, isWord: est.isWord };
  let result: CheckResult | null = null;
  try {
    result = await withAccount((client) => checkOne(candidate, client));
  } catch (error) {
    console.error("Account check failed, falling back", error);
  }
  result ??= await checkOne(candidate, null);
  await remember([result]);
  return result;
}

export type SaveOutcome = { ok: true; link: string } | { ok: false; error: string };

/** "Save" = create a channel on the owner's account and put the username on it. */
export async function saveUsername(username: string): Promise<SaveOutcome> {
  if (!isValidUsername(username)) {
    return { ok: false, error: "Юз должен состоять ровно из 5 латинских букв без цифр." };
  }
  const { data: existing } = await supabaseAdmin
    .from("saved_usernames")
    .select("link")
    .eq("username", username)
    .maybeSingle();
  if (existing) return { ok: true, link: existing.link };

  try {
    const created = await withAccount((client) => createChannelWithUsername(client, username));
    if (!created) {
      return { ok: false, error: "Сначала подключите аккаунт Telegram во вкладке «Аккаунт»." };
    }
    const { error } = await supabaseAdmin.from("saved_usernames").insert({
      username,
      channel_id: created.channelId,
      link: created.link,
      estimate_ton: estimateTon(username).ton,
    });
    if (error) console.error("Saving username row failed", error.message);
    await supabaseAdmin
      .from("username_checks")
      .update({ status: "taken", confirmed: true })
      .eq("username", username);
    return { ok: true, link: created.link };
  } catch (error) {
    const code = tgErrorCode(error);
    if (code === "USERNAME_OCCUPIED" || code === "USERNAME_PURCHASE_AVAILABLE") {
      await supabaseAdmin
        .from("username_checks")
        .update({ status: code === "USERNAME_OCCUPIED" ? "taken" : "fragment", confirmed: true })
        .eq("username", username);
    }
    return { ok: false, error: describeTgError(error) };
  }
}

export async function listFree() {
  const { data, error } = await supabaseAdmin
    .from("username_checks")
    .select("username, estimate_ton, is_word, confirmed, checked_at")
    .eq("status", "free")
    .eq("skipped", false)
    .order("checked_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return data;
}

export async function listSaved() {
  const { data, error } = await supabaseAdmin
    .from("saved_usernames")
    .select("username, link, estimate_ton, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return data;
}

export async function skipUsername(username: string) {
  await supabaseAdmin.from("username_checks").update({ skipped: true }).eq("username", username);
}
````

### `src/lib/finder/candidates.ts`
_Правило юза, оценка TON, генерация кандидатов_

````ts
import { WORDS } from "./words";

/** The search rule: exactly 5 Latin letters, no digits, no underscores. */
export function isValidUsername(value: string): boolean {
  return /^[a-z]{5}$/.test(value);
}

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@/, "").toLowerCase();
}

export function meetsThreshold(estimateTon: number, minTon: number): boolean {
  return estimateTon >= minTon;
}

const VOWELS = "aeiou";
const RARE = "qxzjw";
const WORD_RANK = new Map(WORDS.map((w, i) => [w, i] as const));

function shape(u: string): string {
  return [...u].map((ch) => (VOWELS.includes(ch) ? "v" : "c")).join("");
}

export type Estimate = { ton: number; isWord: boolean };

/**
 * Rough resale estimate in TON. Real common words are worth the most; made-up
 * names are worth something only when they are easy to read and say.
 */
export function estimateTon(u: string): Estimate {
  if (!isValidUsername(u)) return { ton: 0, isWord: false };

  const rank = WORD_RANK.get(u);
  if (rank !== undefined) {
    return { ton: Math.round(150 - (110 * rank) / WORDS.length), isWord: true };
  }

  const distinct = new Set(u).size;
  if (distinct === 1) return { ton: 80, isWord: false };

  const s = shape(u);
  let ton: number;
  if (s === "cvcvc" || s === "vcvcv") ton = 14;
  else if (s === "cvccv" || s === "cvvcv" || s === "cvcvv" || s === "vccvc") ton = 11;
  else if (/ccc|vvv/.test(s) || !s.includes("v")) ton = 2;
  else ton = 7;

  const rare = [...u].filter((ch) => RARE.includes(ch)).length;
  ton -= rare * 4;
  if (u === [...u].reverse().join("")) ton += 6; // palindrome
  if (distinct === 2) ton += 6; // e.g. lolol
  if (/(.)\1/.test(u) && s !== "cvccv") ton -= 2; // awkward doubles

  return { ton: Math.max(1, ton), isWord: false };
}

const CONS = "bdfghklmnprstvbdlmnrst";
const PATTERNS = ["cvcvc", "cvcvc", "vcvcv", "cvccv", "cvvcv", "cvcvv"];

function pick(source: string | readonly string[], rand: () => number): string {
  return source[Math.floor(rand() * source.length)] ?? "a";
}

export function randomBrandable(rand: () => number): string {
  const pattern = pick(PATTERNS, rand);
  return [...pattern].map((p) => pick(p === "c" ? CONS : VOWELS, rand)).join("");
}

export type Candidate = { username: string; ton: number; isWord: boolean };

/** Fresh candidates that already satisfy the letter rule and the TON threshold. */
export function pickCandidates(opts: {
  count: number;
  minTon: number;
  wordsOnly: boolean;
  rand: () => number;
}): Candidate[] {
  const out = new Map<string, Candidate>();
  const add = (username: string) => {
    const est = estimateTon(username);
    if (isValidUsername(username) && meetsThreshold(est.ton, opts.minTon)) {
      out.set(username, { username, ton: est.ton, isWord: est.isWord });
    }
  };
  const wordShare = opts.wordsOnly ? opts.count : Math.ceil(opts.count / 3);
  for (let i = 0; i < wordShare * 3 && out.size < wordShare; i++) add(pick(WORDS, opts.rand));
  if (!opts.wordsOnly) {
    for (let i = 0; i < opts.count * 20 && out.size < opts.count; i++) {
      add(randomBrandable(opts.rand));
    }
  }
  return [...out.values()];
}
````

### `src/lib/finder/pages.ts`
_Разбор страниц fragment.com и t.me_

````ts
export type FragmentVerdict = { onFragment: boolean; label: string };

/**
 * Reads the answer to GET fragment.com/username/<name> fetched without following
 * redirects. Fragment redirects to its search page only for names it does not
 * list; any page it serves (auction, for sale, sold, taken) means "on Fragment".
 */
export function parseFragment(httpStatus: number, html: string): FragmentVerdict {
  if (httpStatus >= 300 && httpStatus < 400) return { onFragment: false, label: "Unavailable" };
  if (httpStatus !== 200) return { onFragment: true, label: "Unknown" };
  const match = /tm-section-header-status[^>]*>([^<]*)</.exec(html);
  return { onFragment: true, label: match?.[1]?.trim() || "Unknown" };
}

/** The public t.me page shows a title only for a name somebody holds. */
export function tmeLooksFree(html: string): boolean {
  return !html.includes("tgme_page_title");
}
````

### `src/lib/finder/account.server.ts`
_Аккаунт Telegram: вход, проверка юза, создание канала, тексты ошибок_

````ts
import type { TelegramClient } from "telegram";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { connectTelegram } from "@/lib/tg/client.server";
import { loadGram } from "@/lib/tg/gram.server";
import { decrypt, encrypt } from "./crypto.server";

export type AccountStage = "none" | "code" | "password" | "ready";

function apiCredentials(): { apiId: number; apiHash: string } | null {
  const apiId = Number(process.env["TG_API_ID"]);
  const apiHash = process.env["TG_API_HASH"];
  if (!apiId || !apiHash) return null;
  return { apiId, apiHash };
}

export function accountConfigured(): boolean {
  return apiCredentials() !== null;
}

async function readRow() {
  const { data, error } = await supabaseAdmin.from("tg_session").select("*").eq("id", 1).single();
  if (error) throw new Error(error.message);
  return data;
}

async function writeRow(patch: {
  stage: AccountStage;
  session_enc?: string | null;
  phone?: string | null;
  phone_code_hash?: string | null;
}) {
  const { error } = await supabaseAdmin
    .from("tg_session")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) throw new Error(error.message);
}

export async function accountStatus(): Promise<{ stage: AccountStage; phone: string | null }> {
  const row = await readRow();
  return { stage: row.stage as AccountStage, phone: row.phone };
}

/** Telegram error code such as PHONE_CODE_INVALID, or "" when it is not a Telegram error. */
export function tgErrorCode(error: unknown): string {
  if (error && typeof error === "object" && "errorMessage" in error) {
    return String((error as { errorMessage: unknown }).errorMessage);
  }
  return "";
}

export function describeTgError(error: unknown): string {
  const code = tgErrorCode(error);
  if (code.startsWith("FLOOD") || code === "FLOOD") {
    const seconds = (error as { seconds?: number }).seconds;
    return seconds
      ? `Telegram просит подождать ${Math.ceil(seconds / 60)} мин. перед следующей попыткой.`
      : "Telegram просит подождать перед следующей попыткой.";
  }
  const known: Record<string, string> = {
    PHONE_NUMBER_INVALID: "Неверный номер телефона. Укажите его в формате +79991234567.",
    PHONE_CODE_INVALID: "Неверный код. Проверьте и введите ещё раз.",
    PHONE_CODE_EXPIRED: "Код устарел. Запросите новый.",
    PASSWORD_HASH_INVALID: "Неверный облачный пароль.",
    API_ID_INVALID: "Telegram не принял API ID и API hash. Проверьте их на my.telegram.org.",
    CHANNELS_ADMIN_PUBLIC_TOO_MUCH:
      "На аккаунте достигнут лимит публичных каналов. Освободите один из старых юзов.",
    CHANNELS_TOO_MUCH: "На аккаунте слишком много каналов. Удалите лишние.",
    USERNAME_OCCUPIED: "Этот юз уже кто-то занял.",
    USERNAME_INVALID: "Telegram не разрешает такой юз.",
    USERNAME_PURCHASE_AVAILABLE: "Этот юз продаётся на Fragment, занять его бесплатно нельзя.",
    AUTH_KEY_UNREGISTERED: "Сеанс Telegram завершён. Подключите аккаунт заново.",
    SESSION_REVOKED: "Сеанс Telegram завершён. Подключите аккаунт заново.",
  };
  if (known[code]) return known[code];
  console.error("Telegram account error", error);
  return code ? `Telegram вернул ошибку: ${code}` : "Не удалось связаться с Telegram. Попробуйте ещё раз.";
}

async function open(sessionEnc: string | null): Promise<TelegramClient> {
  const creds = apiCredentials();
  if (!creds) throw new Error("ACCOUNT_NOT_CONFIGURED");
  const session = sessionEnc ? await decrypt(sessionEnc) : "";
  return connectTelegram(session, creds.apiId, creds.apiHash);
}

async function saveSession(client: TelegramClient): Promise<string> {
  return encrypt(String(client.session.save()));
}

export async function sendLoginCode(phone: string): Promise<void> {
  const { Api } = await loadGram();
  const creds = apiCredentials();
  if (!creds) throw new Error("ACCOUNT_NOT_CONFIGURED");
  const client = await open(null);
  try {
    const sent = await client.invoke(
      new Api.auth.SendCode({
        phoneNumber: phone,
        apiId: creds.apiId,
        apiHash: creds.apiHash,
        settings: new Api.CodeSettings({}),
      }),
    );
    if (!(sent instanceof Api.auth.SentCode)) throw new Error("Unexpected login response");
    await writeRow({
      stage: "code",
      session_enc: await saveSession(client),
      phone,
      phone_code_hash: sent.phoneCodeHash,
    });
  } finally {
    await client.destroy();
  }
}

export async function submitLoginCode(code: string): Promise<AccountStage> {
  const { Api } = await loadGram();
  const row = await readRow();
  if (row.stage !== "code" || !row.phone || !row.phone_code_hash || !row.session_enc) {
    throw new Error("Сначала запросите код.");
  }
  const client = await open(row.session_enc);
  try {
    let stage: AccountStage = "ready";
    try {
      await client.invoke(
        new Api.auth.SignIn({
          phoneNumber: row.phone,
          phoneCodeHash: row.phone_code_hash,
          phoneCode: code,
        }),
      );
    } catch (error) {
      if (tgErrorCode(error) !== "SESSION_PASSWORD_NEEDED") throw error;
      stage = "password";
    }
    await writeRow({
      stage,
      session_enc: await saveSession(client),
      phone_code_hash: stage === "ready" ? null : row.phone_code_hash,
    });
    return stage;
  } finally {
    await client.destroy();
  }
}

export async function submitPassword(password: string): Promise<void> {
  const { Api, computeCheck } = await loadGram();
  const row = await readRow();
  if (row.stage !== "password" || !row.session_enc) throw new Error("Сначала введите код.");
  const client = await open(row.session_enc);
  try {
    const info = await client.invoke(new Api.account.GetPassword());
    await client.invoke(
      new Api.auth.CheckPassword({ password: await computeCheck(info, password) }),
    );
    await writeRow({ stage: "ready", session_enc: await saveSession(client), phone_code_hash: null });
  } finally {
    await client.destroy();
  }
}

export async function disconnectAccount(): Promise<void> {
  const { Api } = await loadGram();
  const row = await readRow();
  if (row.session_enc && row.stage === "ready") {
    try {
      const client = await open(row.session_enc);
      try {
        await client.invoke(new Api.auth.LogOut());
      } finally {
        await client.destroy();
      }
    } catch (error) {
      console.error("Telegram logout failed", error);
    }
  }
  await writeRow({ stage: "none", session_enc: null, phone: null, phone_code_hash: null });
}

/** Runs work on the owner's connected account; returns null when no account is connected. */
export async function withAccount<T>(work: (client: TelegramClient) => Promise<T>): Promise<T | null> {
  if (!accountConfigured()) return null;
  const row = await readRow();
  if (row.stage !== "ready" || !row.session_enc) return null;
  const client = await open(row.session_enc);
  try {
    return await work(client);
  } catch (error) {
    const code = tgErrorCode(error);
    if (code === "AUTH_KEY_UNREGISTERED" || code === "SESSION_REVOKED") {
      await writeRow({ stage: "none", session_enc: null, phone_code_hash: null });
    }
    throw error;
  } finally {
    await client.destroy();
  }
}

export type AccountVerdict = "free" | "taken" | "fragment";

export async function checkOnAccount(client: TelegramClient, username: string): Promise<AccountVerdict> {
  const { Api } = await loadGram();
  try {
    const free = await client.invoke(new Api.account.CheckUsername({ username }));
    return free ? "free" : "taken";
  } catch (error) {
    const code = tgErrorCode(error);
    if (code === "USERNAME_PURCHASE_AVAILABLE") return "fragment";
    if (code === "USERNAME_INVALID" || code === "USERNAME_OCCUPIED") return "taken";
    throw error;
  }
}

/** Creates a channel on the owner's account and gives it the public username. */
export async function createChannelWithUsername(
  client: TelegramClient,
  username: string,
): Promise<{ channelId: string; link: string }> {
  const { Api } = await loadGram();
  const created = await client.invoke(
    new Api.channels.CreateChannel({ title: username, about: "", broadcast: true }),
  );
  const chat = "chats" in created ? created.chats[0] : undefined;
  if (!chat || !(chat instanceof Api.Channel)) throw new Error("Telegram не создал канал.");
  try {
    await client.invoke(new Api.channels.UpdateUsername({ channel: chat, username }));
  } catch (error) {
    // Never leave an empty channel behind when the username could not be set.
    try {
      await client.invoke(new Api.channels.DeleteChannel({ channel: chat }));
    } catch (cleanupError) {
      console.error("Channel cleanup failed", cleanupError);
    }
    throw error;
  }
  return { channelId: String(chat.id), link: `https://t.me/${username}` };
}
````

### `src/lib/finder/words.ts`
_Словарь 5-буквенных слов по популярности_

````ts
// Common English 5-letter words, ordered by how often they are used (most common first).
// Fixed list: do not grow it in code; a larger dictionary belongs in the database.
export const WORDS: readonly string[] = (
  "about other which their there first would these click price state email world music " +
  "after video where books links years order items group under games could great hotel " +
  "store terms right local those using phone forum based black check index being women " +
  "today south pages found house photo power while three total place think north posts " +
  "media water since guide board white small times sites level hours image title shall " +
  "class still money every visit tools reply value press learn print stock point sales " +
  "large table start model human movie march yahoo going study staff again april never " +
  "users topic below party login legal above quote story rates young field paper girls " +
  "night texas poker issue range court audio light write offer given files event china " +
  "needs might month major areas space cards child enter share added radio until color " +
  "track least trade david green close drive short means daily beach costs style front " +
  "parts early miles sound works rules final adult thing cheap third gifts cover often " +
  "watch deals words linux james heart error clear makes india taken known cases quick " +
  "whole later basic shows along among death speed brand stuff japan doing loans shoes " +
  "entry notes force river album views plans build types lines apply asked cross weeks " +
  "lower union names leave teens woman cable score shown flash ideas allow homes super " +
  "asian cause focus rooms voice comes brown forms glass happy smith thank prior sport " +
  "ready round built blood earth nokia italy basis award peter extra rated quite horse " +
  "stars lists owner takes bring input agent valid grand trial units wrote ships metal " +
  "funds guest seems trust multi grade panel floor match plant sense stage goods maybe " +
  "spain youth break dance apple enjoy block civil steel songs fixed wrong hands paris " +
  "fully worth peace coast grant agree blogs scale stand frame chief gives heard begin " +
  "royal clean bible suite vegas chris piece sheet seven older cells looks calls whose " +
  "naked lives stone tests buyer steve label scott canon waste chair phase motor shirt " +
  "crime count claim patch santa alone jones saint drugs joint fresh dates upper prime " +
  "limit began louis steps shops creek urban tours labor admin heavy solid theme touch " +
  "goals serve magic mount smart latin avoid birth virus abuse facts faith chain moved " +
  "reach sorry gamma truth films owned draft chart jesus clubs equal codes kinds teams " +
  "funny tried named laser harry taxes mouse brain dream false falls stats carry hello " +
  "clips brief ended eight wants alert queen sweet diego truck votes ocean signs depth " +
  "train feeds route frank anime speak query rural judge bytes fight filed korea banks " +
  "kelly leads brian miami wales minor noted spent davis helps cycle sleep scene drink " +
  "intel rings henry guess ahead devel delta cisco alpha bonus adobe trees dress refer " +
  "babes layer spend clock ratio proof empty maine ideal specs parks cream boxes hills " +
  "aware shape irish firms usage mixed exist wheel angel width noise array greek sharp " +
  "occur knows coach kevin plate logic sizes plain costa trail buddy setup blues scope " +
  "crazy bears mouth meter fruit mysql lewis sugar stick allen genre slide exact bound " +
  "storm micro dolls paint delay pilot czech novel ultra idaho plays truly lodge broad " +
  "swiss sarah clark foods guard newly raise drama bands lunch audit polls tower yours " +
  "jason shell solar catch doubt tasks const doors forth bruce split twice egypt shift " +
  "simon marks loved birds saved shots moore treat piano risks ports teach rapid hairy " +
  "dutch boots holds pulse metro strip pearl heads logos honda bills opera asset blank " +
  "humor lived tight meant plane meets tampa grace susan adams villa inner roman taste " +
  "trips sides turns cache lease proud giant seats alarm usual angle vinyl worst honor " +
  "eagle pants nurse quiet comic crown maker crack picks smoke craft apart blind coins " +
  "gross epson actor finds fifth prize dirty wayne alive prove wings ridge modem larry " +
  "skill moves throw trend rhode worse boats tells fiber graph talks bonds fraud roger " +
  "crash inter grove spray roads faces mayor yield hence radar lakes diary kings flags " +
  "baker shock walls ebony drawn beast dodge pizza yards woods jokes twiki globe dicke " +
  "kerry ghost pride keith linda chile maria brass plaza quest trans booty acres venue " +
  "vital excel modes enemy wells opens lucky thick iraqi vista chips terry flood arena " +
  "grown jerry smile lands armed laura tokyo nikon candy pills tiger folks boost icons " +
  "moral keeps pound roses bread tough gonna chest billy craig solve nancy tones sight " +
  "towns worry reads roles glory saudi fault karen jimmy rugby fluid barry devil grass " +
  "marie kenya sized manga theft swing dated shoot elite poems robot winds gnome roots " +
  "noble shore loves loose slots rocks genes hosts atlas feels ralph corps liver decor " +
  "texts evans fails aging alice intro clerk mills jeans fonts favor sigma xhtml aside " +
  "essay camps aaron trace packs spoke arrow rough weird holes blade meals robin strap " +
  "crowd cloud valve knife shelf liked adopt fotos outer tales islam nodes seeds cited " +
  "skype tired steam acute stood carol stack curve amber trunk waves camel lamps juice " +
  "chase sauce beads flows fewer proxy lanka voted bikes gates slave lycos zdnet combo " +
  "haven charm basin ranch drunk toner latex delhi alien broke nepal nylon discs rocky " +
  "fleet bunch cents omega civic saver grill grain wanna seeks gains spots salon turbo " +
  "thats aimed reset brush spare kodak skirt honey gauge faced sixth farms cheat sandy " +
  "macro laugh pitch autos perry dozen teeth cloth stamp lotus cargo salem likes tapes " +
  "zones races maple depot blend julie janet phpbb probe helen lopez debug chuck ebook " +
  "bingo minds xanax sunny leeds cedar blair hopes mason burns pumps mario utils pairs " +
  "chose blast tommy brake congo olive cyber clone relay tears oasis angry lover rolls " +
  "malta daddy ferry omaha loads motel rally dying stuck stops vocal organ lemon toxic " +
  "bench rider butts bobby sheep wines salad paste katie relax sword sells coral pixel " +
  "float colin paths acids dairy admit fancy samoa squad wages males chaos wheat bases " +
  "unity bride begun socks essex fever drums rover flame tanks spell emily annex sudan " +
  "hints wired elvis argue arise jamie chess oscar menus canal amino herbs lying drill " +
  "bryan hobby tries trick myers drops wider screw blame fifty uncle jacob randy brick " +
  "naval donna cabin eddie fired perth syria klein tires retro anger suits glenn handy " +
  "crops guild tribe batch alter ghana edges twins amend chick thong medal walks booth " +
  "indie bones breed polar msgid carey danny patio lloyd beans ellis snake julia berry " +
  "ought fixes sends mazda timer tyler verse highs ellen racks nasty tumor watts forty " +
  "tubes floyd queue skins exams welsh belly haiti elder sonic thumb twist ranks debut " +
  "volvo penny ivory remix alias newer spice ascii donor trash manor diane disco endif " +
  "minus milan shade digit lions pools lyric grave howto devon saves lobby punch gotta " +
  "karma betty lucas mardi shake holly silly mercy fence diana shame fatal flesh jesse " +
  "qatar sheer witch cohen puppy kathy smell satin promo tunes lucia nerve renew locks " +
  "euros rebel hired hindu kills slope nails whats rides rehab merit disks condo fairy " +
  "shaft casio kitty drain monte fires panic leone onion beats merry scuba verde dried " +
  "derby annie derek steal fears tuner alike sagem scout dealt bucks badge wrist heath " +
  "lexus realm jenny yemen buses rouge yeast kenny yukon singh brook wives xerox sorts " +
  "vsnet papua armor viral pipes laden aruba merge edgar dubai allan sperm filme craps " +
  "frost sally yacht tracy whale shark grows cliff tract shine wendy diffs ozone pasta " +
  "serum swift inbox focal samba wound belle cindy lined boxed cubic spies elect bunny " +
  "chevy tions flyer baths emacs climb sparc dover token kinda dylan belts burke clara " +
  "flush hayes moses johns jewel teddy dryer ruled funky joins scary mpegs cakes mixer " +
  "sbjct tooth stays drove upset mines logan lance colon lanes purse align bless crest " +
  "alloy plots tulsa casey draws bloom loops surge tahoe souls spank vault wires mails " +
  "blake orbit niger bacon paxil spine trout apnic fatty joyce marco isaac oxide badly " +
  "scoop sanyo blink carlo tiles tamil fuzzy grams forge dense brave awful meyer wagon " +
  "knock peers quilt notre mambo flour choir blond burst wiley fibre daisy crude bored " +
  "allah fares hoped safer marsh ricky theta stake arbor " +
  ""
).trim().split(" ");
````

### `src/lib/finder/store.server.ts`
_Настройки и проверка владельца_

````ts
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { botCall } from "./bot-api.server";
import { verifyInitData } from "./initdata.server";

export async function getSettings() {
  const { data, error } = await supabaseAdmin
    .from("owner_settings")
    .select("*")
    .eq("id", 1)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export type Settings = Awaited<ReturnType<typeof getSettings>>;

export async function updateSettings(patch: Partial<Omit<Settings, "id">>) {
  const { error } = await supabaseAdmin
    .from("owner_settings")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) throw new Error(error.message);
}

export async function ensureBotId(settings: Settings): Promise<number> {
  if (settings.bot_id) return settings.bot_id;
  const me = await botCall<{ id: number; username?: string }>("getMe");
  await updateSettings({ bot_id: me.id, bot_username: me.username ?? null });
  return me.id;
}

export class NotOwnerError extends Error {
  constructor() {
    super("NOT_OWNER");
  }
}

/** Every Mini App request must come from the bot's owner, proven by Telegram's signature. */
export async function requireOwner(initData: string): Promise<Settings> {
  const settings = await getSettings();
  const botId = await ensureBotId(settings);
  const userId = await verifyInitData(initData, botId);
  if (userId === null || !settings.owner_tg_id || userId !== settings.owner_tg_id) {
    throw new NotOwnerError();
  }
  return settings;
}

export type Guarded<T> = { ok: true; data: T } | { ok: false; error: string };

/** Runs Mini App work only for the verified owner; failures come back as readable text. */
export async function guarded<T>(
  initData: string,
  work: (settings: Settings) => Promise<T>,
): Promise<Guarded<T>> {
  let settings: Settings;
  try {
    settings = await requireOwner(initData);
  } catch (error) {
    if (error instanceof NotOwnerError) {
      return { ok: false, error: "Доступ только для владельца бота. Откройте приложение из своего бота." };
    }
    console.error("Owner check failed", error);
    return { ok: false, error: "Не удалось проверить доступ. Попробуйте ещё раз." };
  }
  try {
    return { ok: true, data: await work(settings) };
  } catch (error) {
    console.error("Mini app request failed", error);
    return { ok: false, error: "Что-то пошло не так. Попробуйте ещё раз." };
  }
}
````

### `src/lib/finder/crypto.server.ts`
_Шифрование сессии аккаунта (AES-GCM)_

````ts
// AES-GCM for the saved Telegram session; the key never leaves the server.
async function key(): Promise<CryptoKey> {
  const secret = process.env["TG_SESSION_KEY"];
  if (!secret) throw new Error("TG_SESSION_KEY is not configured");
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encrypt(plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await key(),
    new TextEncoder().encode(plain),
  );
  return `${Buffer.from(iv).toString("base64")}.${Buffer.from(data).toString("base64")}`;
}

export async function decrypt(value: string): Promise<string> {
  const [ivPart, dataPart] = value.split(".");
  if (!ivPart || !dataPart) throw new Error("Bad session payload");
  const data = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: Buffer.from(ivPart, "base64") },
    await key(),
    Buffer.from(dataPart, "base64"),
  );
  return new TextDecoder().decode(data);
}
````

### `src/lib/finder/bot-api.server.ts`
_Вызов Bot API через шлюз Lovable — ЗАМЕНИТЬ на прямой api.telegram.org_

````ts
const GATEWAY_URL = "https://connector-gateway.lovable.dev/telegram";

/** Calls a Telegram Bot API method through the connector gateway. */
export async function botCall<T = unknown>(method: string, body: object = {}): Promise<T> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const telegramKey = process.env["TELEGRAM_API_KEY"];
  if (!lovableKey) throw new Error("LOVABLE_API_KEY is not configured");
  if (!telegramKey) throw new Error("TELEGRAM_API_KEY is not configured");

  const response = await fetch(`${GATEWAY_URL}/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": telegramKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const errorBody = await response.text();
    console.error(`Telegram ${method} failed [${response.status}]: ${errorBody}`);
    throw new Error(`Telegram ${method} failed [${response.status}]: ${errorBody}`);
  }
  const json = (await response.json()) as { ok: boolean; result: T; description?: string };
  if (!json.ok) throw new Error(`Telegram ${method} failed: ${json.description ?? "unknown"}`);
  return json.result;
}
````

### `src/lib/finder/initdata.ts`
_Mini App: разбор initData_

````ts
/** Splits Mini App initData into the string Telegram signed and the fields we read. */
export function parseInitData(initData: string, botId: number) {
  const params = new URLSearchParams(initData);
  const signature = params.get("signature") ?? "";
  const authDate = Number(params.get("auth_date") ?? 0);
  let userId: number | null = null;
  try {
    const user = JSON.parse(params.get("user") ?? "null") as { id?: unknown } | null;
    if (user && typeof user.id === "number") userId = user.id;
  } catch {
    userId = null;
  }
  const lines = [...params.entries()]
    .filter(([k]) => k !== "hash" && k !== "signature")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`);
  return {
    signature,
    authDate,
    userId,
    checkString: `${botId}:WebAppData\n${lines.join("\n")}`,
  };
}
````

### `src/lib/finder/initdata.server.ts`
_Mini App: проверка подписи initData_

````ts
import { parseInitData } from "./initdata";

// Telegram's production Ed25519 key for third-party Mini App validation.
const TELEGRAM_PUBLIC_KEY = "e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d";
const MAX_AGE_SECONDS = 24 * 60 * 60;

/** Returns the Telegram user id when initData carries a valid, fresh Telegram signature. */
export async function verifyInitData(initData: string, botId: number): Promise<number | null> {
  const parsed = parseInitData(initData, botId);
  if (!parsed.signature || parsed.userId === null) return null;
  if (Math.abs(Date.now() / 1000 - parsed.authDate) > MAX_AGE_SECONDS) return null;
  try {
    const publicKey = await crypto.subtle.importKey(
      "raw",
      Buffer.from(TELEGRAM_PUBLIC_KEY, "hex"),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    const ok = await crypto.subtle.verify(
      { name: "Ed25519" },
      publicKey,
      Buffer.from(parsed.signature, "base64url"),
      new TextEncoder().encode(parsed.checkString),
    );
    return ok ? parsed.userId : null;
  } catch (error) {
    console.error("initData verification failed", error);
    return null;
  }
}
````

### `src/lib/finder/finder.functions.ts`
_Mini App: серверные функции_

````ts
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  accountConfigured,
  accountStatus,
  describeTgError,
  disconnectAccount,
  sendLoginCode,
  submitLoginCode,
  submitPassword,
} from "./account.server";
import { checkSingle, listFree, listSaved, runSearch, saveUsername, skipUsername } from "./search.server";
import { guarded, updateSettings } from "./store.server";

const initData = z.string().min(1).max(8192);
const auth = z.object({ initData });
const username = z.string().regex(/^[a-z]{5}$/);

type ActionResult = { done: true } | { done: false; message: string };

async function accountAction(work: () => Promise<unknown>): Promise<ActionResult> {
  try {
    await work();
    return { done: true };
  } catch (error) {
    if (error instanceof Error && !("errorMessage" in error) && /^[А-Яа-я]/.test(error.message)) {
      return { done: false, message: error.message };
    }
    return { done: false, message: describeTgError(error) };
  }
}

export const getState = createServerFn({ method: "POST" })
  .inputValidator((d) => auth.parse(d))
  .handler(({ data }) =>
    guarded(data.initData, async (settings) => {
      const [account, free, saved] = await Promise.all([accountStatus(), listFree(), listSaved()]);
      return {
        settings: {
          minTon: settings.min_ton,
          wordsOnly: settings.words_only,
          autoEnabled: settings.auto_enabled,
        },
        account: { configured: accountConfigured(), stage: account.stage, phone: account.phone },
        free,
        saved,
      };
    }),
  );

export const findUsernames = createServerFn({ method: "POST" })
  .inputValidator((d) => auth.parse(d))
  .handler(({ data }) =>
    guarded(data.initData, async (settings) => {
      const outcome = await runSearch({ minTon: settings.min_ton, wordsOnly: settings.words_only });
      return { found: outcome.found.length, checked: outcome.checked, warning: outcome.warning };
    }),
  );

export const checkUsername = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ initData, username }).parse(d))
  .handler(({ data }) => guarded(data.initData, () => checkSingle(data.username)));

export const saveUsernameFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ initData, username }).parse(d))
  .handler(({ data }) => guarded(data.initData, () => saveUsername(data.username)));

export const skipUsernameFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ initData, username }).parse(d))
  .handler(({ data }) =>
    guarded(data.initData, async () => {
      await skipUsername(data.username);
      return { done: true };
    }),
  );

export const saveSettings = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        initData,
        minTon: z.number().int().min(1).max(1000).optional(),
        wordsOnly: z.boolean().optional(),
        autoEnabled: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(({ data }) =>
    guarded(data.initData, async () => {
      await updateSettings({
        ...(data.minTon !== undefined ? { min_ton: data.minTon } : {}),
        ...(data.wordsOnly !== undefined ? { words_only: data.wordsOnly } : {}),
        ...(data.autoEnabled !== undefined ? { auto_enabled: data.autoEnabled } : {}),
      });
      return { done: true };
    }),
  );

export const accountSendCode = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ initData, phone: z.string().regex(/^\+\d{7,15}$/) }).parse(d),
  )
  .handler(({ data }) => guarded(data.initData, () => accountAction(() => sendLoginCode(data.phone))));

export const accountSubmitCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ initData, code: z.string().regex(/^\d{4,8}$/) }).parse(d))
  .handler(({ data }) => guarded(data.initData, () => accountAction(() => submitLoginCode(data.code))));

export const accountSubmitPassword = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ initData, password: z.string().min(1).max(256) }).parse(d))
  .handler(({ data }) =>
    guarded(data.initData, () => accountAction(() => submitPassword(data.password))),
  );

export const accountDisconnect = createServerFn({ method: "POST" })
  .inputValidator((d) => auth.parse(d))
  .handler(({ data }) => guarded(data.initData, () => accountAction(() => disconnectAccount())));
````

### `src/lib/tg/client.server.ts`
_GramJS-клиент (специфика хостинга Lovable)_

````ts
import type { TelegramClient } from "telegram";
import { loadGram } from "./gram.server";
import { WorkerWebSocket } from "./ws-socket.server";

const DC_HOSTS: Record<number, string> = {
  1: "pluto",
  2: "venus",
  3: "aurora",
  4: "vesta",
  5: "flora",
};

function dcHost(dcId: number): string {
  return `${DC_HOSTS[dcId] ?? "venus"}.web.telegram.org`;
}

/** Builds a connected MTProto client for the given saved session ("" for a new login). */
export async function connectTelegram(
  sessionString: string,
  apiId: number,
  apiHash: string,
): Promise<TelegramClient> {
  const { TelegramClient, StringSession, ConnectionTCPObfuscated } = await loadGram();
  const session = new StringSession(sessionString);
  const dcId = session.dcId || 2;
  session.setDC(dcId, dcHost(dcId), 443);
  const client = new TelegramClient(session, apiId, apiHash, {
    connectionRetries: 2,
    useWSS: true,
    connection: ConnectionTCPObfuscated,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    networkSocket: WorkerWebSocket as any,
    deviceModel: "Username Finder",
    appVersion: "1.0",
  });
  // DC migrations must also go through the wss hosts, never raw IPs.
  client.getDC = async (id: number) => ({ id, ipAddress: dcHost(id), port: 443 });
  client.setLogLevel("error" as never);
  await client.connect();
  return client;
}
````

### `src/lib/tg/gram.server.ts`
_Ленивая загрузка GramJS_

````ts
// GramJS is loaded on demand: it is large, and at load it probes localStorage,
// which throws on some server hosts. Every use goes through loadGram().
async function load() {
  try {
    void globalThis.localStorage?.getItem("x");
  } catch {
    Object.defineProperty(globalThis, "localStorage", { value: undefined, configurable: true });
  }
  const [core, sessions, network, password] = await Promise.all([
    import("telegram"),
    import("telegram/sessions"),
    import("telegram/network"),
    import("telegram/Password"),
  ]);
  return {
    Api: core.Api,
    TelegramClient: core.TelegramClient,
    StringSession: sessions.StringSession,
    ConnectionTCPObfuscated: network.ConnectionTCPObfuscated,
    computeCheck: password.computeCheck,
  };
}

let cached: ReturnType<typeof load> | undefined;

export function loadGram() {
  cached ??= load();
  return cached;
}
````

### `src/lib/tg/ws-socket.server.ts`
_WebSocket для GramJS (на обычном сервере не нужен)_

````ts
// Socket for GramJS built on the runtime's global WebSocket.
// GramJS treats every non-browser runtime as Node and opens raw TCP, which the
// Worker runtime cannot rely on; Telegram's wss endpoints work everywhere.
const closeError = new Error("WebSocket was closed");

export class WorkerWebSocket {
  private client: WebSocket | undefined;
  private stream: Buffer = Buffer.alloc(0);
  private closed = true;
  private canRead: Promise<boolean> = Promise.resolve(false);
  private resolveRead: ((value: boolean) => void) | undefined;

  private resetRead() {
    this.canRead = new Promise((resolve) => {
      this.resolveRead = resolve;
    });
  }

  async readExactly(length: number): Promise<Buffer> {
    let out: Buffer = Buffer.alloc(0);
    let left = length;
    while (true) {
      const chunk = await this.read(left);
      out = Buffer.concat([out, chunk]);
      left -= chunk.length;
      if (!left) return out;
    }
  }

  async read(length: number): Promise<Buffer> {
    if (this.closed) throw closeError;
    await this.canRead;
    if (this.closed) throw closeError;
    const out = this.stream.subarray(0, length);
    this.stream = this.stream.subarray(length);
    if (this.stream.length === 0) this.resetRead();
    return Buffer.from(out);
  }

  async readAll(): Promise<Buffer> {
    if (this.closed || !(await this.canRead)) throw closeError;
    const out = this.stream;
    this.stream = Buffer.alloc(0);
    this.resetRead();
    return out;
  }

  async connect(port: number, host: string, testServers = false): Promise<this> {
    this.stream = Buffer.alloc(0);
    this.resetRead();
    this.closed = false;
    const url = `wss://${host}:${port}/apiws${testServers ? "_test" : ""}`;
    const ws = new WebSocket(url, "binary");
    ws.binaryType = "arraybuffer";
    this.client = ws;
    return new Promise((resolve, reject) => {
      ws.onopen = () => resolve(this);
      ws.onerror = () => reject(new Error(`WebSocket connection to ${host} failed`));
      ws.onclose = () => {
        this.closed = true;
        this.resolveRead?.(false);
      };
      ws.onmessage = (event: MessageEvent) => {
        const data = event.data as ArrayBuffer;
        this.stream = Buffer.concat([this.stream, Buffer.from(data)]);
        this.resolveRead?.(true);
      };
    });
  }

  write(data: Buffer) {
    if (this.closed) throw closeError;
    this.client?.send(new Uint8Array(data));
  }

  async close() {
    this.client?.close();
    this.closed = true;
  }

  toString() {
    return "WorkerWebSocket";
  }
}
````

### `src/routes/api/public/telegram/webhook.ts`
_Webhook Telegram (заменить на long polling)_

````ts
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const telegramKey = process.env["TELEGRAM_API_KEY"];
        if (!telegramKey) return new Response("Server configuration error", { status: 500 });

        // Telegram echoes the secret we registered; anything else is not Telegram.
        const { createHash, timingSafeEqual } = await import("node:crypto");
        const expected = Buffer.from(
          createHash("sha256").update(`telegram-webhook:${telegramKey}`).digest("base64url"),
        );
        const actual = Buffer.from(request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "");
        if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
          return new Response("Unauthorized", { status: 401 });
        }

        const update = (await request.json()) as { update_id?: unknown };
        if (typeof update.update_id !== "number") return Response.json({ ok: true, ignored: true });

        try {
          const { handleUpdate } = await import("@/lib/finder/bot.server");
          await handleUpdate(update as never, new URL(request.url).origin);
        } catch (error) {
          // Answer 200 anyway: a retry of the same update would be ignored as a duplicate.
          console.error("Webhook failed", error);
        }
        return Response.json({ ok: true });
      },
    },
  },
});
````

### `src/routes/api/public/jobs/auto-search.ts`
_Запуск фонового поиска по cron_

````ts
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/auto-search")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { runAutoSearch } = await import("@/lib/finder/bot.server");
        return Response.json(await runAutoSearch());
      },
    },
  },
});
````

### `src/routes/index.tsx`
_Mini App: страница_

````tsx
import { createFileRoute } from "@tanstack/react-router";

import { MiniApp, type Tab } from "@/components/mini-app";

const TITLE = "Поиск юзов Telegram";
const DESCRIPTION = "Личный mini app: свободные юзы из 5 букв без цифр, которых нет на Fragment.";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } => {
    const tab = search["tab"];
    return tab === "saved" || tab === "account" ? { tab } : {};
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    scripts: [
      // Pick light or dark before the first paint; Telegram's own setting takes over once it loads.
      {
        children:
          "document.documentElement.classList.toggle('dark',matchMedia('(prefers-color-scheme: dark)').matches)",
      },
      { src: "https://telegram.org/js/telegram-web-app.js" },
    ],
  }),
  component: Index,
});

function Index() {
  const { tab } = Route.useSearch();
  return <MiniApp tab={tab ?? "search"} />;
}
````

### `src/components/mini-app.tsx`
_Mini App: интерфейс в стиле Apple_

````tsx
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Bookmark, Loader2, Search, UserRound } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  accountDisconnect,
  accountSendCode,
  accountSubmitCode,
  accountSubmitPassword,
  checkUsername,
  findUsernames,
  getState,
  saveSettings,
  saveUsernameFn,
  skipUsernameFn,
} from "@/lib/finder/finder.functions";
import { isValidUsername, normalizeUsername } from "@/lib/finder/candidates";

export type Tab = "search" | "saved" | "account";

type TelegramWebApp = {
  initData: string;
  ready: () => void;
  expand: () => void;
  colorScheme?: "light" | "dark";
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  onEvent?: (event: "themeChanged", handler: () => void) => void;
};

/** Light or dark follows Telegram's own setting, and Telegram's header is tinted to match. */
function applyTheme(app: TelegramWebApp) {
  const dark = app.colorScheme === "dark";
  document.documentElement.classList.toggle("dark", dark);
  const color = dark ? "#000000" : "#f2f2f7";
  try {
    app.setHeaderColor?.(color);
    app.setBackgroundColor?.(color);
  } catch {
    // Older Telegram clients do not support custom colours.
  }
}

const FIELD = "h-11 rounded-xl border-0 bg-secondary px-3.5 text-[17px] shadow-none";
const WIDE = "h-11 w-full rounded-xl text-[17px] font-semibold shadow-none";
const ROW_LABEL = "text-[17px] font-normal";

function readTelegram(): TelegramWebApp | undefined {
  return (window as unknown as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram?.WebApp;
}

const STATE_KEY = ["finder-state"];

export function MiniApp({ tab }: { tab: Tab }) {
  // undefined = still looking for Telegram, "" = opened outside Telegram
  const [initData, setInitData] = useState<string | undefined>(undefined);

  useEffect(() => {
    let tries = 0;
    const look = () => {
      const app = readTelegram();
      if (app?.initData) {
        applyTheme(app);
        app.onEvent?.("themeChanged", () => applyTheme(app));
        app.ready();
        app.expand();
        setInitData(app.initData);
        return true;
      }
      return false;
    };
    if (look()) return;
    const timer = window.setInterval(() => {
      tries += 1;
      if (look() || tries >= 15) {
        window.clearInterval(timer);
        if (tries >= 15) setInitData((current) => current ?? "");
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, []);

  if (initData === undefined) return <Centered>Загрузка…</Centered>;
  if (initData === "") {
    return (
      <Centered>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Поиск юзов</h1>
        <p className="mt-2">
          Это приложение работает внутри Telegram. Откройте своего бота и нажмите «Открыть поиск».
        </p>
      </Centered>
    );
  }
  return <Screens tab={tab} initData={initData} />;
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 text-center text-[15px] leading-snug text-muted-foreground">
      <div className="max-w-xs">{children}</div>
    </main>
  );
}

function Screens({ tab, initData }: { tab: Tab; initData: string }) {
  const loadState = useServerFn(getState);
  const state = useQuery({ queryKey: STATE_KEY, queryFn: () => loadState({ data: { initData } }) });

  let body: ReactNode;
  if (state.isPending) body = <p className="py-16 text-center text-sm text-muted-foreground">Загрузка…</p>;
  else if (state.isError) body = <Notice>Не удалось загрузить данные. Закройте и откройте приложение снова.</Notice>;
  else if (!state.data.ok) body = <Notice>{state.data.error}</Notice>;
  else if (tab === "saved") body = <SavedScreen data={state.data.data} />;
  else if (tab === "account") body = <AccountScreen data={state.data.data} initData={initData} />;
  else body = <SearchScreen data={state.data.data} initData={initData} />;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-background">
      <main className="flex-1 px-4 pb-28 pt-8">{body}</main>
      <nav className="fixed inset-x-0 bottom-0 mx-auto grid max-w-md grid-cols-3 border-t border-border/60 bg-background/80 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]">
        <TabLink to="search" active={tab} icon={<Search />} label="Поиск" />
        <TabLink to="saved" active={tab} icon={<Bookmark />} label="Сохранённые" />
        <TabLink to="account" active={tab} icon={<UserRound />} label="Аккаунт" />
      </nav>
    </div>
  );
}

function TabLink({ to, active, icon, label }: { to: Tab; active: Tab; icon: ReactNode; label: string }) {
  const selected = to === active;
  return (
    <Link
      to="/"
      search={{ tab: to }}
      replace
      aria-current={selected ? "page" : undefined}
      className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium [&_svg]:size-6 ${
        selected ? "text-primary" : "text-muted-foreground"
      }`}
    >
      {icon}
      {label}
    </Link>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-card px-4 py-3.5 text-[15px] leading-snug text-muted-foreground">{children}</p>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <h2 className="mb-1.5 px-4 text-[13px] uppercase tracking-wide text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

type StateData = Extract<Awaited<ReturnType<typeof getState>>, { ok: true }>["data"];

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: STATE_KEY });
}

function UsernameRow({
  username,
  ton,
  hint,
  action,
}: {
  username: string;
  ton: number | null;
  hint?: string;
  action: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-[17px] font-medium tracking-tight text-foreground">@{username}</p>
        <p className="truncate text-[13px] text-muted-foreground">
          {ton !== null && <span className="text-ton">≈ {ton} TON</span>}
          {hint ? ` · ${hint}` : ""}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">{action}</div>
    </li>
  );
}

function SearchScreen({ data, initData }: { data: StateData; initData: string }) {
  const refresh = useRefresh();
  const find = useServerFn(findUsernames);
  const check = useServerFn(checkUsername);
  const save = useServerFn(saveUsernameFn);
  const skip = useServerFn(skipUsernameFn);
  const settings = useServerFn(saveSettings);
  const [minTon, setMinTon] = useState(String(data.settings.minTon));
  const [word, setWord] = useState("");

  const findMutation = useMutation({
    mutationFn: () => find({ data: { initData } }),
    onSuccess: (result) => {
      if (!result.ok) return void toast.error(result.error);
      if (result.data.warning) toast.warning(result.data.warning);
      toast(
        result.data.found > 0
          ? `Найдено свободных: ${result.data.found}`
          : `В этой пачке свободных нет (проверено: ${result.data.checked})`,
      );
      void refresh();
    },
    onError: () => toast.error("Поиск не удался. Попробуйте ещё раз."),
  });

  const checkMutation = useMutation({
    mutationFn: (username: string) => check({ data: { initData, username } }),
    onSuccess: (result) => {
      if (!result.ok) return void toast.error(result.error);
      const r = result.data;
      toast(r.status === "free" ? `@${r.username} свободен, ≈ ${r.ton} TON` : `@${r.username}: ${r.note}`);
      void refresh();
    },
    onError: () => toast.error("Проверка не удалась. Попробуйте ещё раз."),
  });

  const saveMutation = useMutation({
    mutationFn: (username: string) => save({ data: { initData, username } }),
    onSuccess: (result, username) => {
      if (!result.ok) return void toast.error(result.error);
      if (result.data.ok) toast.success(`@${username} сохранён: канал создан`);
      else toast.error(result.data.error);
      void refresh();
    },
    onError: () => toast.error("Сохранить не удалось. Попробуйте ещё раз."),
  });

  const skipMutation = useMutation({
    mutationFn: (username: string) => skip({ data: { initData, username } }),
    onSuccess: () => void refresh(),
  });

  const settingsMutation = useMutation({
    mutationFn: (patch: { minTon?: number; wordsOnly?: boolean }) => settings({ data: { initData, ...patch } }),
    onSuccess: (result) => {
      if (!result.ok) toast.error(result.error);
      void refresh();
    },
  });

  const typed = normalizeUsername(word);
  const commitMinTon = () => {
    const value = Math.round(Number(minTon));
    if (!Number.isFinite(value) || value < 1 || value > 1000) return setMinTon(String(data.settings.minTon));
    if (value !== data.settings.minTon) settingsMutation.mutate({ minTon: value });
  };

  return (
    <>
      <h1 className="text-[34px] font-bold leading-tight tracking-tight">Поиск юзов</h1>
      <p className="mt-1 text-[15px] leading-snug text-muted-foreground">5 букв, без цифр, свободные и не на Fragment.</p>

      <Button className="mt-6 h-[50px] w-full rounded-[14px] text-[17px] font-semibold shadow-none" disabled={findMutation.isPending} onClick={() => findMutation.mutate()}>
        {findMutation.isPending ? <Loader2 className="animate-spin" /> : <Search />}
        {findMutation.isPending ? "Ищу, до 20 секунд…" : "Найти"}
      </Button>

      <Section title="Фильтры">
        <div className="divide-y divide-border rounded-2xl bg-card">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
            <Label htmlFor="min-ton" className={ROW_LABEL}>Минимальная оценка, TON</Label>
            <Input
              id="min-ton"
              inputMode="numeric"
              className="h-9 w-20 rounded-lg border-0 bg-secondary text-right text-[17px] shadow-none"
              value={minTon}
              onChange={(event) => setMinTon(event.target.value)}
              onBlur={commitMinTon}
            />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
            <Label htmlFor="words-only" className={ROW_LABEL}>Только настоящие слова</Label>
            <Switch
              id="words-only"
              checked={data.settings.wordsOnly}
              onCheckedChange={(checked) => settingsMutation.mutate({ wordsOnly: checked })}
            />
          </div>
        </div>
      </Section>

      <Section title="Проверить свой вариант">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (isValidUsername(typed)) checkMutation.mutate(typed);
            else toast.error("Нужно ровно 5 латинских букв без цифр.");
          }}
        >
          <Input
            aria-label="Юз для проверки"
            placeholder="belto"
            maxLength={6}
            autoCapitalize="none"
            autoCorrect="off"
            className="h-11 rounded-xl border-0 bg-card px-4 text-[17px] shadow-none"
            value={word}
            onChange={(event) => setWord(event.target.value)}
          />
          <Button type="submit" variant="ghost" className="h-11 rounded-xl bg-card px-4 text-[17px] text-primary shadow-none" disabled={checkMutation.isPending}>
            Проверить
          </Button>
        </form>
      </Section>

      <Section title={`Свободные (${data.free.length})`}>
        {data.free.length === 0 ? (
          <Notice>Пока пусто. Нажмите «Найти» — бот проверит новую пачку.</Notice>
        ) : (
          <ul className="divide-y divide-border rounded-2xl bg-card">
            {data.free.map((row) => (
              <UsernameRow
                key={row.username}
                username={row.username}
                ton={row.estimate_ton}
                hint={row.confirmed ? (row.is_word ? "слово" : "сочетание") : "не проверен"}
                action={
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 rounded-full bg-primary/10 px-3.5 text-[15px] font-semibold text-primary hover:bg-primary/15 hover:text-primary"
                      disabled={saveMutation.isPending}
                      onClick={() => saveMutation.mutate(row.username)}
                    >
                      {saveMutation.isPending && saveMutation.variables === row.username ? "Создаю…" : "Сохранить"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="size-8 rounded-full p-0 text-muted-foreground"
                      aria-label={`Пропустить ${row.username}`}
                      onClick={() => skipMutation.mutate(row.username)}
                    >
                      ✕
                    </Button>
                  </>
                }
              />
            ))}
          </ul>
        )}
      </Section>
      {data.account.stage !== "ready" && (
        <p className="mt-2 px-4 text-[13px] leading-snug text-muted-foreground">
          Чтобы сохранять юзы и получать точную проверку, подключите аккаунт во вкладке «Аккаунт».
        </p>
      )}
    </>
  );
}

function SavedScreen({ data }: { data: StateData }) {
  return (
    <>
      <h1 className="text-[34px] font-bold leading-tight tracking-tight">Сохранённые</h1>
      <p className="mt-1 text-[15px] leading-snug text-muted-foreground">Юзы, которые закреплены за вашими каналами.</p>
      <div className="mt-5">
        {data.saved.length === 0 ? (
          <Notice>Здесь появятся юзы после нажатия «Сохранить».</Notice>
        ) : (
          <ul className="divide-y divide-border rounded-2xl bg-card">
            {data.saved.map((row) => (
              <UsernameRow
                key={row.username}
                username={row.username}
                ton={row.estimate_ton}
                hint={new Date(row.created_at).toLocaleDateString("ru-RU")}
                action={
                  <Button asChild size="sm" variant="ghost" className="h-8 rounded-full bg-primary/10 px-3.5 text-[15px] font-semibold text-primary hover:bg-primary/15 hover:text-primary">
                    <a href={row.link} target="_blank" rel="noreferrer">
                      Канал
                    </a>
                  </Button>
                }
              />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function AccountScreen({ data, initData }: { data: StateData; initData: string }) {
  const refresh = useRefresh();
  const sendCode = useServerFn(accountSendCode);
  const submitCode = useServerFn(accountSubmitCode);
  const submitPassword = useServerFn(accountSubmitPassword);
  const disconnect = useServerFn(accountDisconnect);
  const settings = useServerFn(saveSettings);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");

  type Step = { ok: true; data: { done: true } | { done: false; message: string } } | { ok: false; error: string };
  const onStep = (result: Step) => {
    if (!result.ok) toast.error(result.error);
    else if (!result.data.done) toast.error(result.data.message);
    void refresh();
  };
  const onError = () => toast.error("Не удалось связаться с Telegram. Попробуйте ещё раз.");

  const phoneMutation = useMutation({ mutationFn: () => sendCode({ data: { initData, phone: phone.replace(/[\s()-]/g, "") } }), onSuccess: onStep, onError });
  const codeMutation = useMutation({ mutationFn: () => submitCode({ data: { initData, code: code.trim() } }), onSuccess: onStep, onError });
  const passwordMutation = useMutation({ mutationFn: () => submitPassword({ data: { initData, password } }), onSuccess: onStep, onError });
  const disconnectMutation = useMutation({ mutationFn: () => disconnect({ data: { initData } }), onSuccess: onStep, onError });
  const autoMutation = useMutation({
    mutationFn: (autoEnabled: boolean) => settings({ data: { initData, autoEnabled } }),
    onSuccess: () => void refresh(),
  });

  const { stage, configured } = data.account;

  return (
    <>
      <h1 className="text-[34px] font-bold leading-tight tracking-tight">Аккаунт</h1>
      <p className="mt-1 text-[15px] leading-snug text-muted-foreground">
        Аккаунт Telegram нужен, чтобы создавать каналы и закреплять за ними юзы.
      </p>

      <Section title="Telegram">
        {!configured ? (
          <Notice>
            Подключение пока недоступно: не добавлены API ID и API hash с my.telegram.org.
          </Notice>
        ) : stage === "ready" ? (
          <div className="rounded-2xl bg-card p-4">
            <p className="text-[17px]">Подключён{data.account.phone ? `: ${data.account.phone}` : ""}</p>
            <Button
              variant="ghost"
              className="mt-3 h-11 w-full rounded-xl bg-secondary text-[17px] text-destructive shadow-none hover:text-destructive"
              disabled={disconnectMutation.isPending}
              onClick={() => disconnectMutation.mutate()}
            >
              Отключить аккаунт
            </Button>
          </div>
        ) : stage === "code" ? (
          <form className="space-y-3 rounded-2xl bg-card p-4" onSubmit={(e) => { e.preventDefault(); codeMutation.mutate(); }}>
            <Label htmlFor="code" className="text-[15px] font-normal text-muted-foreground">Код из Telegram для {data.account.phone}</Label>
            <Input id="code" className={FIELD} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
            <Button type="submit" className={WIDE} disabled={codeMutation.isPending || code.trim().length < 4}>
              {codeMutation.isPending ? "Проверяю…" : "Подтвердить"}
            </Button>
            <Button type="button" variant="ghost" className="h-11 w-full rounded-xl text-[17px] text-primary hover:text-primary" onClick={() => disconnectMutation.mutate()}>
              Другой номер
            </Button>
          </form>
        ) : stage === "password" ? (
          <form className="space-y-3 rounded-2xl bg-card p-4" onSubmit={(e) => { e.preventDefault(); passwordMutation.mutate(); }}>
            <Label htmlFor="password" className="text-[15px] font-normal text-muted-foreground">Облачный пароль Telegram</Label>
            <Input id="password" className={FIELD} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button type="submit" className={WIDE} disabled={passwordMutation.isPending || password.length === 0}>
              {passwordMutation.isPending ? "Проверяю…" : "Войти"}
            </Button>
          </form>
        ) : (
          <form className="space-y-3 rounded-2xl bg-card p-4" onSubmit={(e) => { e.preventDefault(); phoneMutation.mutate(); }}>
            <Label htmlFor="phone" className="text-[15px] font-normal text-muted-foreground">Номер телефона</Label>
            <Input id="phone" className={FIELD} type="tel" inputMode="tel" placeholder="+79991234567" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Button type="submit" className={WIDE} disabled={phoneMutation.isPending || phone.trim().length < 8}>
              {phoneMutation.isPending ? "Отправляю код…" : "Получить код"}
            </Button>
            <p className="text-[13px] leading-snug text-muted-foreground">
              Код придёт в Telegram. Вход появится в списке ваших активных сеансов, его можно завершить в любой момент.
            </p>
          </form>
        )}
      </Section>

      <Section title="Фоновый поиск">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-card px-4 py-3">
          <div className="min-w-0">
            <Label htmlFor="auto" className={ROW_LABEL}>Искать автоматически</Label>
            <p className="mt-0.5 text-[13px] text-muted-foreground">Раз в час бот проверяет пачку и пишет о находках.</p>
          </div>
          <Switch id="auto" checked={data.settings.autoEnabled} onCheckedChange={(checked) => autoMutation.mutate(checked)} />
        </div>
      </Section>
    </>
  );
}
````

---

**Конец промпта.** Начинай работу с раздела 0.
