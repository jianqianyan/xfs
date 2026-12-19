import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
const run = promisify(execFile)
const path = require('node:path')
export const profiles = [
  ['身份证阅读器','IDCARDREADER','GrgSp_PhyIdcCRTID'],
  ['IC 卡阅读器','ICCardReader','GrgSp_PhyIdcRF'],
  ['扫码器','BARCODE BarcodeScanner BCR BCR30','GrgSp_PhyBcrScanner'],
  ['A4 打印机','A4Printer','GrgSp_PhySysPrinter'],
  ['传感器与指示灯','Sensors SIU SIU30 Indicators','GrgSp_PhySiu']
]
export function match(output:string) {
  return profiles.map(([name, aliases, provider]) => {
    const found = aliases.split(' ').filter(alias => output.split(/^HKEY_/mi).some(block =>
      block.split(/\r?\n/)[0].trim().toLowerCase().endsWith('\\'+alias.toLowerCase()) &&
      new RegExp('^\\s*Provider\\s+REG_SZ\\s+'+provider+'\\s*$','im').test(block)))
    return { name, aliases, provider, found }
  })
}
export async function inspect() {
  const reg = path.join(process.env.SystemRoot!,'System32','reg.exe')
  const roots = ['HKCU','HKU\\.DEFAULT']
  const results = await Promise.allSettled(roots.map(root =>
    run(reg,['query', root+'\\XFS\\LOGICAL_SERVICES','/s'],{windowsHide:true,timeout:4000})))
  return { unavailable: roots.filter((_,i)=>results[i].status==='rejected'),
    devices: match(results.map(r=>r.status==='fulfilled'?r.value.stdout:'').join('\n')) }
}


