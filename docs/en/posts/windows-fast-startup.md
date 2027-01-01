---
title: "You turned the PC off and on. It did not restart."
description: "Windows Fast Startup saves part of the system at shutdown and loads it again. Why Shut down and Restart do different things."
category: infra
date: 2017-07-01
updated: 2027-01-01
period: half
---

Your PC is acting up, so you turn it off and on, and nothing changes. Then you choose Restart from the menu and it is fixed. Were those not the same thing?

Not since Windows 8. The reason is a feature called Fast Startup.

## Shutting down does not stop everything

With Fast Startup on, shutting down signs you out but saves the state of the Windows core and its drivers to disk. When you turn the PC on again, it loads that state and does not start from the beginning. It is similar to hibernation, and it makes starting faster.

Restart does not do this. It stops everything and starts from nothing. So if you are trying to fix a problem, choose Restart and not Shut down.

## What this can cause

- A problem in a driver or service survives being turned off and on.
- Updates do not finish. [Microsoft's documentation](https://learn.microsoft.com/en-us/troubleshoot/windows-client/deployment/updates-not-install-with-fast-startup) says that some can complete only after a full shutdown, and tells you to choose Restart.
- A program that expects to run once at startup may behave differently, because services carry on and do not start fresh.
- On a PC with a second operating system, the Windows disk may not open for writing.

## How to tell

```powershell
(Get-CimInstance Win32_OperatingSystem).LastBootUpTime
```

If you turned the PC on this morning and this shows a date several days ago, it came up with Fast Startup.

```powershell
Get-WinEvent -FilterHashtable @{
    LogName = 'System'
    ProviderName = 'Microsoft-Windows-Kernel-Boot'
    Id = 27
} -MaxEvents 5 | Select-Object TimeCreated, Message
```

The event log records how it started. `0x0` is a full start, and `0x1` is Fast Startup.

## Turning it off

For one full shutdown, hold `Shift` while you click Shut down. You can also restart from a command line.

```powershell
shutdown /r /t 0
```

To turn it off for good, open Power Options in Control Panel, choose what the power buttons do, and clear "Turn on fast startup." If it is greyed out, first click "Change settings that are currently unavailable."

There is no need to do this on every PC. If nothing is wrong, a faster start is a good thing.

## If you write software for Windows

Do not assume that turning a PC off and on is a restart.

- Do not use the time since startup to decide whether this is the first start of the day.
- Separate what happens at sign-in from what happens when a service starts.
- Test both: shut down and turn on, and restart.

When you help someone, "Did you choose Restart?" is a better question than "Did you turn it off and on?"
