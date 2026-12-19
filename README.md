# I64P 自助服务系统

在 Windows x64 开发。默认打开业务首页，尚未接入实际办理事项。设备测试页和业务页共用厂商直连 Hook。测试页没有权限控制，仅供开发联调。

## 恢复开发环境

本地仓库不保存安装程序、运行时二进制、依赖目录和构建产物。在干净工作区使用 Node.js 22 和 npm，按顺序执行以下 PowerShell 命令。

```powershell
npm.cmd ci
npm.cmd ci --prefix bridge/ffi --cpu=ia32 --ignore-scripts
Push-Location bridge
npm.cmd pack node-win-x86@22.21.0
tar -xf node-win-x86-22.21.0.tgz package/bin/node.exe
Pop-Location
Get-FileHash bridge/package/bin/node.exe
npm.cmd start
```

本次验证的 32 位 node.exe 的 SHA256 为 `9A6CF3570B09B744BF675D0EA984ECB0CA3F92931D40F17EE423E142DF4D3C5E`。

## 开发和测试

- 业务首页在 `src/BusinessHome.vue`，主导航在 `src/App.vue`。
- 设备测试页在 `src/DeviceTest.vue`，设备方法和状态由 `src/hooks/useGrg.ts` 维护。
- `npm test` 运行服务测试，`npm run test:x86` 验证 32 位 FFI 和方法分发。
- `npm run test:navigation` 使用隐藏窗口检查导航。需要本机已安装广电运通驱动，测试会加载驱动。
- `npm run installer` 构建 Windows x64 离线安装程序到 release 目录。

使用 npm run start:grg 直达设备测试。默认启动业务首页。0.5.0 仅提供厂商驱动直连，旧版可在本地提交 d1c854e 中查看。

## 真机测试

操作步骤见 [使用说明](使用说明.txt)。在装有匹配驱动的空闲开发机上执行 `npm run test:drivers` 可重新生成本机报告，逐项记录导出定位和实际调用。该命令及导航测试会打开逻辑实例并读取状态。请勿在业务进行中运行。

设备测试和业务页共用 [JS API](JS-API.md)。
