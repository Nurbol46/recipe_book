# Frontend

## Локальный запуск

1. Убедитесь, что PostgreSQL запущен. При необходимости:

   ```bash
   sudo systemctl start postgresql
   ```

2. Из корня проекта примените миграции и запустите Django:

   ```bash
   venv/bin/python manage.py migrate
   venv/bin/python manage.py runserver 127.0.0.1:8000
   ```

3. В другом терминале установите frontend-зависимости и запустите Vite:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

4. Откройте <http://localhost:5173/>.

Vite проксирует запросы `/api/v1/` и `/media/` к локальному Django-серверу,
поэтому отдельная настройка CORS для разработки не требуется.
