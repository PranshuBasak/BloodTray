# Traylit

A Windows tray app with many small tools. Traylit is a rewrite of `noqter/QUANT` in
[Blood](https://github.com/anomalyco/blood). It is at an early stage: the toolchain and workspace
are in place, the app is not.

Blood is pre-alpha and changes often, so the version is pinned in `workspace.blood`.

## Set up

Windows 10 or 11 (x64). From the project folder:

```bat
powershell -File tools\setup.ps1
```

It checks for Blood, LLVM and the MSVC build tools, and prints the install command for anything
missing. Then it downloads the Windows SDK into `.toolchain` and the QUANT source, which serves as
the specification, into `.reference`. No administrator rights are needed. It is safe to run again.

## Test

```bat
tools\b.cmd blood test
```

`tools\b.cmd` runs a command with the compiler and SDK paths set, so run every `blood` command
through it.

## License

MIT, see `LICENSE`.
