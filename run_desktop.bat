@echo off
setlocal EnableExtensions
chcp 65001 >nul

cd /d "%~dp0"
title R34 Gallery

rem Приложение для ПК: сервер и окно. Консоль нужна только для первой
rem установки pywebview — дальше окно открывается само.
rem Файл сохранён в UTF-8, поэтому chcp 65001 идёт первым.

echo.
echo   +----------------------------------------------------------+
echo   ^|  R34 GALLERY                                             ^|
echo   ^|  приложение для ПК / desktop app                         ^|
echo   +----------------------------------------------------------+
echo.

set "PYTHON_EXE=python"
where python >nul 2>nul
if not errorlevel 1 goto have_python
where py >nul 2>nul
if errorlevel 1 goto no_python
set "PYTHON_EXE=py -3"

:have_python
call %PYTHON_EXE% --version >nul 2>&1
if errorlevel 1 goto bad_python

echo   [1/3] Python .................. ok
echo.

echo   [2/3] Зависимости / dependencies
%PYTHON_EXE% -c "import flask, requests, Crypto, webview" >nul 2>&1
if not errorlevel 1 goto deps_ready

echo         ставим из requirements.txt и pywebview...
echo         installing from requirements.txt and pywebview...
%PYTHON_EXE% -m pip install --upgrade pip >nul 2>&1
%PYTHON_EXE% -m pip install -r requirements.txt pywebview > "%~dp0.pip-install.log" 2>&1
if errorlevel 1 goto deps_failed
echo         ok - установлено / installed
goto deps_done

:deps_ready
echo         ok - уже установлены, pip пропущен / already installed, pip skipped
goto deps_done

:deps_done
echo.
echo   [3/3] Окно приложения / app window
echo.

rem pythonw: без чёрного окна консоли. Ошибки покажет само приложение.
where pythonw >nul 2>nul
if errorlevel 1 goto run_console
start "" pythonw "%~dp0desktop\r34_app.py" %*
goto end

:run_console
call %PYTHON_EXE% "%~dp0desktop\r34_app.py" %*
goto end

:no_python
echo.
echo   [x] Python не найден / Python not found
echo       Установите Python 3 и запустите файл снова.
echo       Install Python 3 and run this file again:
echo       https://www.python.org/downloads/windows/
echo.
pause
exit /b 1

:bad_python
echo   [x] Не удалось запустить Python / Failed to start Python
pause
exit /b 1

:deps_failed
echo.
echo   [x] Установка не удалась / install failed
echo       лог / log: .pip-install.log
echo.
type "%~dp0.pip-install.log"
echo.
pause
exit /b 1

:end
