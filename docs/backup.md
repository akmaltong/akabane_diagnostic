# Резервная копия базы

Каждую ночь в 02:00 (Душанбе) GitHub делает копию всех таблиц и файлов чата,
шифрует её паролем `BACKUP_PASSWORD` и хранит 90 дней.
Без пароля файл открыть нельзя.

## Где скачать
Actions → backup-db → нужный запуск → внизу Artifacts → `akabane-backup-…`.

## Как открыть (на компьютере)
```
unzip akabane-backup-*.zip
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in akabane-backup-*.tar.gz.enc | tar -xzf -
```
Появится папка `backup`: `tables/*.json` — таблицы, `files/` — файлы чата.

## Как вернуть в базу
```
SUPABASE_SERVICE_KEY=... python scripts/restore_db.py backup          # проверка, ничего не пишет
SUPABASE_SERVICE_KEY=... python scripts/restore_db.py backup --apply  # записать
```
Ничего не удаляется: строки с тем же id обновляются, недостающие добавляются.
