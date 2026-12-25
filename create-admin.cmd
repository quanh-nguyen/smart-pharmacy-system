@echo off
call "%~dp0start-pharmalink.cmd" --admin
if not errorlevel 1 pause
