import type {WebContents} from 'electron'

export async function checkNavigation(web:WebContents){
  await web.executeJavaScript(`(async()=>{
    const el=selector=>document.querySelector(selector)
    const wait=async test=>{
      for(let i=0;i<500;i++){
        if(test())return
        await new Promise(resolve=>setTimeout(resolve,30))
      }
      throw Error('Navigation timeout '+document.body.innerText.slice(0,350))
    }
    const click=async selector=>{
      const button=el(selector)
      if(!button||button.disabled)throw Error('Button unavailable '+selector)
      button.click()
      await Promise.resolve()
      await wait(()=>!el('nav button').disabled)
    }
    const action=async name=>{
      await click('[data-action="'+name+'"]')
      await wait(()=>el('[data-response]'))
      const r=JSON.parse(el('[data-response]').textContent)
      if(r.action!==name||r.mode!=='direct'||!r.responded)throw Error(JSON.stringify(r).slice(0,250))
      return r.data
    }
    if(!el('#business-home')||el('#device-test'))throw Error('Unexpected startup page')
    await click('nav button:last-child')
    await wait(()=>el('[data-device]')&&!el('nav button').disabled)
    for(let i=0;i<5;i++){
      await click('[data-device="'+i+'"]')
      if(document.querySelectorAll('[data-action]').length!==5)throw Error('Unexpected buttons')
      const report=await action('inspect')
      if(report.msxfs||!report.symbols.entries.length)throw Error('Driver check failed')
      for(const key of ['open','version','status','close']){
        const d=await action(key)
        if(d.calls.length!==1||d.opened!==(key!=='close'))throw Error(JSON.stringify(d))
      }
      const d=await action('status')
      if(d.opened||d.calls.length!==3)throw Error('Temporary session did not close')
    }
    await click('[data-batch]')
    await action('open')
    await click('nav button:first-child')
    await wait(()=>el('#business-home')&&!el('#device-test')&&!el('nav button').disabled)
    await click('nav button:last-child')
    await wait(()=>el('[data-device]')&&!el('nav button').disabled)
    await click('[data-device="4"]')
    if((await action('close')).calls.length!==0)throw Error('Leaked session')
  })()`)
}
