# I64P 设备 JS 接口

在本项目 Electron 渲染进程内使用 `window.grg`。业务页、测试页共用预加载脚本，无需引入 Koffi。开发环境默认模拟，安装版默认直连。真实联调使用 `npm run start:grg` 或 `Start-GRG.cmd`。请在空闲测试机上调用。

```js
const { scanner, idCard, icCard, printer, sensors } = window.grg
const reply = await scanner.version()
if (!reply.responded) console.error(reply.error)
else console.log(reply.mode, reply.elapsedMs, reply.data.calls)
```

五个设备对象均提供以下方法。

| 方法 | 操作 |
| --- | --- |
| inspect() | 检测 DLL、版本和导出表 |
| open() | 创建或复用直连实例，句柄留在 32 位子进程 |
| version() | 只查询版本，版本值取决于驱动的返回格式 |
| status() | 只查询底层状态 |
| close() | 释放实例，未打开时返回说明 |
| xfsStatus(logicalName?) | XFS 状态 |
| capabilities(logicalName?) | XFS 设备类别，SIU 还会返回传感器能力字 |
| offline() / restore() | 仅模拟模式，注入离线和恢复 |

额外功能按设备提供。以下每行都是独立调用示例。

```js
await window.grg.idCard.read()              // XFS TRACK1 字段匹配摘要
await window.grg.icCard.read()              // XFS ATR 长度
await window.grg.scanner.scan('BCR')        // XFS 码制和长度
await window.grg.printer.printTest()        // Windows 打印对话框
await window.grg.sensors.xfsStatus('SIU')   // 含 sensorStates
```

XFS 逻辑名可省略，默认依次为 IDCARDREADER、ICCardReader、BARCODE、A4Printer、Sensors。可用别名见测试页下拉框。直连查询不使用下拉框。模拟模式支持上述五类模拟操作，其中传感器用 status()。模拟调用不会访问硬件。

## 生命周期和响应

单次 version() 或 status() 自动打开、调用、释放。重复测试可显式复用实例。

```js
const device = window.grg.sensors
const opened = await device.open()
if (opened.responded && opened.data.opened) {
  try {
    const version = await device.version()
    const status = await device.status()
    console.log(version, status)
  } finally {
    await device.close()
  }
}
```

按顺序 await，不要并发调用。离开测试页或切换环境会释放实例。业务页可以使用 window.grg.release() 统一释放。

响应有 mode、device、action、elapsedMs、responded 字段。responded 为 false 时查看 error。为 true 时查看 data；原生调用明细位于 data.calls，包含 key、rc 和可选的 errorWords。收到响应不代表设备正常。应用不根据未确认的返回码判断业务成功。

接口用于联调。直连方法签名来自指定版本的本地验证，尚需厂商确认。XFS 读证和扫码仅输出摘要，模拟模式会返回虚构数据。没有开放任意 DLL 调用。
