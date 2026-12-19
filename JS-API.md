# useGrg 驱动直连 Hook

在 Vue 3 组件的 setup 或其他组合式函数内调用一次。src 下的页面可使用以下写法，子目录中的页面相应调整导入路径。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useGrg } from './hooks/useGrg'

const { scanner, busy } = useGrg()
const message = ref('')

async function checkScanner() {
  const result = await scanner.status()
  if (!result.responded) {
    message.value = result.error
    return
  }
  const status = result.data.calls.find(call => call.key === 'iGetStatus2')
  message.value = status ? '扫码器返回码 ' + status.rc : '没有收到状态返回码'
}
</script>

<template>
  <button :disabled="busy" @click="checkScanner">查询扫码器</button>
  <p>{{ message }}</p>
</template>
```

## 五个设备

| Hook 属性 | 直连 DLL | 逻辑名 | 版本函数 | 状态函数 |
| --- | --- | --- | --- | --- |
| idCard | RFIDCDev | IDCARDREADER | iGetVersionInfo | iGetDevStatus |
| icCard | RFIDCDev | ICCardReader | iGetVersionInfo | iGetDevStatus |
| scanner | BarcodeScannerDev | BCR | iGetVersion | iGetStatus2 |
| printer | SysPrinterDev | A4Printer | iGetDllVersion | iGetStatus |
| sensors | IOSignalCtrBoardDev | SIU | iGetVersion | iGetIODevStatus |

每个设备提供 inspect()、open()、version()、status()、close() 和只读的 isOpen.value。inspect() 返回文件版本、路径、哈希、导出表，不能用来判断硬件在线。version() 和 status() 单独调用时自动创建和释放实例。isOpen 表示应用保留了实例，不表示通信已初始化。

```ts
const grg = useGrg()

async function checkCardReader() {
  const reader = grg.idCard
  const opened = await reader.open()
  if (!opened.responded) return opened
  try {
    const version = await reader.version()
    const status = await reader.status()
    return { version, status }
  } finally {
    await reader.close()
  }
}
```

身份证与 IC 卡共用底层 DLL。若手动打开其中一个，请先关闭再使用另一个。没有显式打开需求时直接调用 status() 即可。

## 队列、清理与响应

- grg.inspectAll() 检测所有驱动。grg.checkAll() 依次查询各设备版本和状态，返回十项结果。
- grg.busy.value 表示队列是否忙，grg.pending.value 是正在执行的操作。并发请求按顺序执行。
- grg.results['scanner.status'] 保留该方法最近一次结果，grg.logs.value 保留最多 100 条记录。grg.clear() 清空记录。
- 同一窗口下的组件共享 Hook。最后一个使用者销毁时自动释放。KeepAlive 页面只停用而未销毁时，如果不需要保留实例，请自行调用对应 close()。grg.release() 释放全部实例，会影响其他使用者。
- responded 为 false 时读取 error。为 true 时检查 data.calls 的 key、rc、errorWords 和 outputWritten。rc 含义取决于厂商，不要把 responded、非空句柄或进程退出码当成业务成功。elapsedMs 是本次调用耗时。
- 直连签名来自特定驱动版本的本机验证。驱动哈希不匹配会拒绝原生方法调用。无模拟数据、XFS 或系统打印回退。暂不提供身份字段解析、IC 卡读取、扫码或打印业务方法。
- 实际使用示例在 src/DeviceTest.vue。Hook 源码在 src/hooks/useGrg.ts，数据类型在 desktop/devices.ts。

## 身份证阅读器联调

仅在空闲测试机上使用。iInit 自动打开并保留实例，即使返回码非零也应关闭。请按厂商定义核对初始化返回码，再决定是否读取。

~~~ts
const { idCard } = useGrg()
async function testReader(isReady: (rc: number) => boolean) {
  try {
    const init = await idCard.iInit()
    if (!init.responded) return init
    const rc = init.data.calls.find(c => c.key === 'iInit')?.rc
    if (typeof rc !== 'number' || !isReady(rc)) return init
    return await idCard.iReadTrack()
  } finally {
    await idCard.close()
  }
}
~~~

单独调用 iReadTrack 会临时打开实例并在返回后关闭，不自动初始化。segmentBytes 记录三个缓冲区各自首个零字节前的长度，不能据此判断证件有效。直接返回值中 data.calls.find(c => c.key === "iReadTrack")?.rawHex 包含三个 128 字节数据段的十六进制字符串，保留内嵌零字节和尾部补零，不含输入格式字节。全零不能证明读卡成功。原始字节可能含个人信息，请勿记录或上传。共享历史、日志和报告不含 rawHex。

调用参数按本机 RFIDCDev 2.2.8.2 配套 SP 的调用方式推断，限匹配的 DLL 哈希。尚无厂商头文件确认参数或身份证字段格式。开发机可运行 npm run test:drivers -- --test-id 顺序采集两项诊断结果，该命令即使初始化返回非零也会尝试读取。默认批量检测不触发这两项。
