# English Academy

Локальное приложение для изучения английского под Windows. Включает курс, голосовые уроки, разговорный тренажёр, словарь и журнал прогресса.

## Запуск из исходников

В PowerShell из корня проекта с установленным Python 3.12 x64 выполните

```powershell
py -3.12 -m venv .runtime
.\.runtime\Scripts\python.exe -m pip install -r app\requirements.txt
& '.\Запустить English Academy.cmd'
```

Откройте [English Academy](http://127.0.0.1:18743). Вход в ChatGPT и платный голос Live настраиваются отдельно в приложении. Для каждого компьютера нужна собственная настройка. Прогресс и настройки находятся в профиле Windows, за пределами репозитория.

## Проверка

Для тестов нужен Node.js. Браузерные проверки также используют Playwright и Microsoft Edge.

```powershell
.\.runtime\Scripts\python.exe -B app\tests.py
node app/tests-web.js
node app/tests-call.js
node app/tests-live.js
```

Тесты имитируют внешние сервисы. Для переносной сборки используйте `build_portable.py` и `test_portable.py` в среде CPython 3.12 x64 с зависимостями в каталоге установки Python. Готовые ZIP-архивы в историю Git не входят.
