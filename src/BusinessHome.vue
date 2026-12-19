<template>
  <main id="business-home">
    <section>
      <div><p>广电运通　/　I64P</p><h1>欢迎使用自助服务</h1></div>
      <svg viewBox="0 0 300 198" aria-hidden="true">
        <circle cx="155" cy="116" r="105" fill="#c3ede6"/>
        <path d="M110 35h95l-18 109h-95z" fill="#163e53"/>
        <path d="M117 45h77l-10 65h-78z" fill="#fff"/>
        <path d="M126 63h49m-52 14h37m-39 14h44" stroke="#36ad9b" stroke-width="6"/>
        <path d="M92 128h95l33 27v43H59v-43z" fill="#258f88"/>
        <path d="M92 128h95l33 27H59z" fill="#60c9b7"/>
        <path d="M100 172h78" stroke="#143e50" stroke-width="8" stroke-linecap="round"/>
      </svg>
    </section>
    <h2>可办理业务</h2>
    <div class="empty">暂无可办理业务</div>
  </main>
</template>
<style scoped>
main{width:90%;max-width:1200px;margin:40px auto}
section{display:flex;align-items:center;justify-content:space-between;border-radius:24px;background:linear-gradient(110deg,#e0f6f2,#d8eef7);padding:0 6%}
svg{width:32%;max-width:310px}
h1{font-size:clamp(32px,4vw,52px);margin:10px 0}
p{font-weight:bold;color:#087568;letter-spacing:2px}
h2{margin:38px 0 18px;font-size:23px}
.empty{text-align:center;padding:72px 20px;background:white;color:#536d80;border:1px solid #dae5ec;border-radius:18px;font-size:18px}
</style>
