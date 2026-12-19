import {BrowserWindow} from 'electron'

// Windows print dialog, independent of the GRG native driver API.
export async function testPage(parent:BrowserWindow){
  const page=new BrowserWindow({parent,show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}})
  try{
    const html=`<!doctype html><meta charset="utf-8"><style>
      @page{size:A4;margin:20mm}body{font:16pt "Microsoft YaHei";color:#111}
      section{border:1px solid;padding:12mm}hr{height:3mm;background:#222}
      </style><section><h1>I64P 打印测试</h1><hr><p>中文字符 · ABCDEFG · 0123456789</p>
      <p>${new Date().toLocaleString('zh-CN')}</p><p>请核对纸张方向、边框及字迹。</p></section>`
    await page.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html))
    return await new Promise<string>((resolve,reject)=>{
      page.webContents.print({silent:false,pageSize:'A4',printBackground:true},
        (ok,reason)=>ok?resolve('已提交系统打印任务，请核对纸张'):reject(Error(reason||'打印取消')))
    })
  }finally{if(!page.isDestroyed())page.destroy()}
}
