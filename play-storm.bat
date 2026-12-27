@echo off
call "%~dp0play.bat" --game storm %*
exit /b %errorlevel%
