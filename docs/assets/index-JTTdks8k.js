(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const r of document.querySelectorAll('link[rel="modulepreload"]'))n(r);new MutationObserver(r=>{for(const i of r)if(i.type==="childList")for(const a of i.addedNodes)a.tagName==="LINK"&&a.rel==="modulepreload"&&n(a)}).observe(document,{childList:!0,subtree:!0});function t(r){const i={};return r.integrity&&(i.integrity=r.integrity),r.referrerPolicy&&(i.referrerPolicy=r.referrerPolicy),r.crossOrigin==="use-credentials"?i.credentials="include":r.crossOrigin==="anonymous"?i.credentials="omit":i.credentials="same-origin",i}function n(r){if(r.ep)return;r.ep=!0;const i=t(r);fetch(r.href,i)}})();const Ut="v1.0.0",Ye={L:"ライト",G:"ブライト",F:"ディープ",B:"バランス",M:"リッチ"},Ze={1:"クリア",2:"パワフル",3:"エアリー",4:"個性派"};function le(o){const e=o.charAt(0),t=o.charAt(1),n=Ye[e],r=Ze[t];return n&&r?`${n}・${r}`:o}const Ge=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"],gt=["#0ea5e9","#f43f5e","#10b981","#f59e0b","#8b5cf6","#ec4899"];function _(o){return o.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;")}function je(o,e){const t=Array.from(o);return t.length<=e?o:`${t.slice(0,e-1).join("")}…`}function H(o,e,t){return Math.min(t,Math.max(e,o))}function Xt(o){if(!Number.isFinite(o)||o<=0)return"-";const e=Math.round(o),t=(e%12+12)%12,n=Math.floor(e/12)-1;return`${Ge[t]}${n}`}function Ve(o,e,t){const n=[];return o.pitchBand>=.45?n.push("軽やかで抜けの良い声質"):o.pitchBand<=-.3?n.push("深みと厚みのあるリッチな声質"):n.push("軽さと深みの扱いやすいバランス"),o.texture<=-.25?n.push("息成分多め（g/BRE調整と相性良）"):o.texture>=.35&&n.push("しっかりした芯（力強いフレーズ向け）"),o.clarity>=.35?n.push("澄んだクリアな音色"):o.clarity<=-.25&&n.push("ハスキーで味のある質感"),e.power>=.72?n.push("ハリと芯のある声質"):e.quirk>=.65&&n.push("個性が立ちやすい表現特化型"),`${le(t.primary)}（${t.primary}） / ${n.slice(0,2).join("・")}。`}function yt(o,e,t,n){return n.map((r,i)=>{const a=-Math.PI/2+i*2*Math.PI/n.length,s=t*H(r,.04,1);return`${(o+s*Math.cos(a)).toFixed(1)},${(e+s*Math.sin(a)).toFixed(1)}`}).join(" ")}function Et(o){return[o.power,o.highRangeFit,o.expressionSpan,o.lowRangeFit,o.quirk]}function Xe(o){if(o.length===0)return{minMidi:55,maxMidi:74};let e=1/0,t=-1/0;for(const n of o)n.minMidi<e&&(e=n.minMidi),n.maxMidi>t&&(t=n.maxMidi);return{minMidi:Number.isFinite(e)?e:55,maxMidi:Number.isFinite(t)?t:74}}function Qt(o,e,t){if(e)return t;const n=gt[o%gt.length];return n.toLowerCase()===t.toLowerCase()?gt[(o+1)%gt.length]:n}function Qe(o){if(o.length<2)return"";let e=o[0];for(let t=1;t<o.length;t++){const n=o[t];let r=0;for(;r<e.length&&r<n.length&&e[r]===n[r];)r+=1;if(e=e.slice(0,r),!e)break}return e}function Ke(o,e,t){let n=o.trim();const r=e.split(/[\s\-_（(]|CVVC|VCV|CV/i)[0]?.trim(),i=[e,t,r].filter(a=>!!(a&&a.length>=2));i.sort((a,s)=>s.length-a.length);for(const a of i)if(n.startsWith(a)&&n.length>a.length){const s=n.slice(a.length).replace(/^[\s\-_・]+/,"");if(s.length>0){n=s;break}}return n=n.replace(/[\s\-_]*ver\.?\s*\d+(\.\d+)?$/i,"").trim(),n=n.replace(/^[\s\-_・]+|[\s\-_・]+$/g,""),je(n||o,12)}function Je(o){const{output:e,palette:t,selectedEmotionName:n,showOverlay:r,cropImage:i=!0,imageZoom:a=1,imageOffsetY:s=.08,displayBipolar:l,displayRadar:d,baseBipolar:p,baseRadar:g,classification:h,standeeDataUrl:f,standeeMeta:b}=o,$=1200,S=675,y=Xe(e.emotions),u=e.emotions.find(m=>m.name===n),x=u?u.minMidi:y.minMidi,C=u?u.maxMidi:y.maxMidi,w=Math.max(0,C-x)<4,P=(x+C)/2,v=w?5:3,W=w?P-v:x-v,V=w?P+v:C+v,Dt=`${Xt(W)} – ${Xt(V)}`,tt=!!f,et=b?.width??1,X=b?.height??1,Ct=X>0?et/X:1,R=tt&&Math.max(et,X)>=200&&Ct<=1.25,dt=tt&&!R,ot=100,nt=dt?Ct>1.25?Math.min(144,Math.round(ot*Ct)):ot:0,ut=56,vt=33,zt=dt?ut+nt+20:64,kt=e.singerName||"Unnamed Singer",Ht=kt.length,we=Ht>24?26:Ht>16?32:dt&&nt>110?38:42,be=i?"xMidYMid slice":"xMidYMid meet",Ce=dt?`
          <defs>
            <clipPath id="headerIconClip">
              <rect x="${ut}" y="${vt}" width="${nt}" height="${ot}" rx="14" />
            </clipPath>
          </defs>
          <rect x="${ut}" y="${vt}" width="${nt}" height="${ot}" rx="14" fill="${t.bgColor}" stroke="${t.secondaryColor}" stroke-opacity="0.72" stroke-width="1.8" />
          <image href="${f}" x="${ut}" y="${vt}" width="${nt}" height="${ot}" preserveAspectRatio="${be}" clip-path="url(#headerIconClip)" />
        `:"",Y=R?196:308,Z=R?344:352,D=R?100:134,Yt=["ハリ","澄み","キレ","安定","個性"],ve=[.25,.5,.75,1].map(m=>`<polygon points="${yt(Y,Z,D,[m,m,m,m,m])}" fill="none" stroke="${t.borderColor}" stroke-width="${m===1?1.5:1}" />`).join(""),ke=Yt.map((m,M)=>{const k=-Math.PI/2+M*2*Math.PI/Yt.length,F=Y+D*Math.cos(k),T=Z+D*Math.sin(k),q=R?D+24:D+28,Q=Y+q*Math.cos(k),K=Z+(q-4)*Math.sin(k)+5,j=Math.abs(Math.cos(k))<.25?"middle":Math.cos(k)>0?"start":"end";return`
        <line x1="${Y}" y1="${Z}" x2="${F.toFixed(1)}" y2="${T.toFixed(1)}" stroke="${t.borderColor}" stroke-width="1" />
        <text x="${Q.toFixed(1)}" y="${K.toFixed(1)}" text-anchor="${j}" fill="${t.mutedInkColor}" font-size="${R?14.5:16}" font-weight="700">${m}</text>
      `}).join(""),rt=e.emotions.length>=2,St=[],Zt=[];if(rt){const m=Qe(e.emotions.map(M=>M.name.trim()));e.emotions.forEach((M,k)=>{const F=!!(u&&M.name===u.name),T=Qt(k,F,t.accentColor),q=yt(Y,Z,D,Et(F?d:M.radar));F||St.push(`<polygon points="${q}" fill="${T}" fill-opacity="0.13" stroke="${T}" stroke-width="1.8" stroke-opacity="0.78" />`),Zt.push({label:Ke(M.name,kt,m),color:T,bold:F||!u})})}else{const m=yt(Y,Z,D,Et(g));St.push(`<polygon points="${m}" fill="${t.mutedInkColor}" fill-opacity="0.12" stroke="${t.mutedInkColor}" stroke-width="1.6" stroke-dasharray="5 4" />`)}const Se=yt(Y,Z,D,Et(d)),Me=u?2.8:rt&&r?2.4:2.6,Le=!u&&rt&&r?'stroke-dasharray="6 3"':"",Ie=!u&&rt&&r?.16:.28,Mt=R?56:68,Fe=R?342:560;let it=Mt,Gt=R?518:534;const Pe=Zt.slice(0,6).map(m=>{const M=24+m.label.length*12;it+M>Fe&&it>Mt&&(it=Mt,Gt+=22);const k=it,F=Gt;return it+=M,`
        <g>
          <circle cx="${k+5}" cy="${F-4}" r="4.5" fill="${m.color}" />
          <text x="${k+14}" y="${F}" fill="${m.bold?t.inkColor:t.mutedInkColor}" font-size="13" font-weight="${m.bold?700:600}">${_(m.label)}</text>
        </g>
      `}).join(""),Ee=R?(()=>{const T=H(a,1,2.2),q=H(s,0,1);let Q=358,K=158,j=282,ct=414,ft="xMidYMid meet";if(i&&et>0&&X>0){const mt=Math.max(282/et,414/X)*T;j=et*mt,ct=X*mt,Q=358+(282-j)/2,K=158+(414-ct)*q,ft="none"}return`
          <defs>
            <clipPath id="portraitClip">
              <rect x="358" y="158" width="282" height="414" rx="16" />
            </clipPath>
          </defs>
          <rect x="358" y="158" width="282" height="414" rx="16" fill="${t.bgColor}" stroke="${t.secondaryColor}" stroke-opacity="0.58" stroke-width="1.6" />
          <g clip-path="url(#portraitClip)">
            <image href="${f}" x="${Q.toFixed(1)}" y="${K.toFixed(1)}" width="${j.toFixed(1)}" height="${ct.toFixed(1)}" preserveAspectRatio="${ft}" />
          </g>
          <rect x="378" y="569" width="242" height="3" rx="1.5" fill="${t.tertiaryColor}" />
        `})():"",Re=[{key:"pitchBand",left:"リッチ / 深み",right:"ライト / 軽やか",title:"声の響き"},{key:"texture",left:"エアリー / 息",right:"ソリッド / 芯",title:"息 / 芯"},{key:"clarity",left:"ハスキー / ざらつき",right:"クリア / 澄み",title:"クリア度"},{key:"brightness",left:"ダーク",right:"ブライト",title:"明暗"},{key:"attack",left:"なめらか",right:"はきはき / 鋭い",title:"アタック"}],I=R?668:630,B=R?472:490,G=I+B/2,Ae=212,Oe=62,Ue=Re.map((m,M)=>{const k=Ae+M*Oe,F=H(l[m.key],-1,1),T=H(p[m.key],-1,1),q=G+F*(B/2),Q=G+T*(B/2),K=Math.min(G,q),j=Math.abs(q-G),ct=`${F>=0?"+":""}${F.toFixed(2)}`,ft=rt?e.emotions.map((Pt,mt)=>{if(u&&Pt.name===u.name)return"";const De=H(Pt.bipolar[m.key],-1,1),ze=G+De*(B/2),He=Qt(mt,!1,t.accentColor);return`<circle cx="${ze.toFixed(1)}" cy="${k+7}" r="4.5" fill="${He}" fill-opacity="0.88" stroke="${t.surfaceColor}" stroke-width="1.2" />`}).join(""):`<circle cx="${Q.toFixed(1)}" cy="${k+7}" r="5.5" fill="${t.surfaceColor}" stroke="${t.mutedInkColor}" stroke-width="2" />`;return`
        <g>
          <text x="${I}" y="${k-10}" fill="${t.inkColor}" font-size="16" font-weight="700">${m.title}</text>
          <text x="${I+B}" y="${k-10}" text-anchor="end" fill="${t.accentColor}" font-size="14.5" font-weight="700">${ct}</text>
          <rect x="${I}" y="${k}" width="${B}" height="12" rx="6" fill="${t.bgColor}" stroke="${t.borderColor}" stroke-width="1" />
          <rect x="${K.toFixed(1)}" y="${k+1}" width="${Math.max(0,j).toFixed(1)}" height="10" rx="5" fill="${t.accentColor}" fill-opacity="0.86" />
          <line x1="${G}" y1="${k-4}" x2="${G}" y2="${k+16}" stroke="${t.mutedInkColor}" stroke-width="1.5" stroke-opacity="0.7" />
          ${ft}
          <circle cx="${q.toFixed(1)}" cy="${k+6}" r="7.5" fill="${t.accentColor}" stroke="${t.surfaceColor}" stroke-width="2.2" />
          <text x="${I}" y="${k+27}" fill="${t.mutedInkColor}" font-size="13">${m.left}</text>
          <text x="${I+B}" y="${k+27}" text-anchor="end" fill="${t.mutedInkColor}" font-size="13">${m.right}</text>
        </g>
      `}).join(""),z=532,Lt=48,jt=84,st=m=>I+(H(m,Lt,jt)-Lt)/(jt-Lt)*B,ht=st(x),It=st(C),Vt=st(W),Be=st(V),pt=Math.max(w?20:12,It-ht),qe=It-ht<pt?H((ht+It)/2-pt/2,I,I+B-pt):ht,Ne=`<rect x="${Vt.toFixed(1)}" y="${z+2}" width="${Math.max(24,Be-Vt).toFixed(1)}" height="14" rx="7" fill="${t.secondaryAccentColor}" fill-opacity="0.2" stroke="${t.secondaryAccentColor}" stroke-opacity="0.68" stroke-width="1.2" stroke-dasharray="4 3" />`,Te=[{midi:48,label:"C3"},{midi:60,label:"C4"},{midi:72,label:"C5"},{midi:84,label:"C6"}].map(m=>{const M=st(m.midi);return`
        <line x1="${M.toFixed(1)}" y1="${z-2}" x2="${M.toFixed(1)}" y2="${z+20}" stroke="${t.borderColor}" stroke-width="1" />
        <text x="${M.toFixed(1)}" y="${z+40}" text-anchor="middle" fill="${t.mutedInkColor}" font-size="14" font-weight="600">${m.label}</text>
      `}).join(""),at=e.summary,_e=at?`WAV ${at.totalWavCount} 件 · DSP抜粋 ${at.sampledWavCount} 件 · .frq ${at.totalFrqCount} 件 · oto ${at.totalOtoEntries} 件`:"静的・抜粋解析による参考値",We=o.memoText??Ve(l,d,h),Ft=u?`表情: ${_(u.name)}`:"";return`
<svg xmlns="http://www.w3.org/2000/svg" width="${$}" height="${S}" viewBox="0 0 ${$} ${S}" style="font-family: 'Segoe UI', 'Hiragino Sans', 'Yu Gothic UI', sans-serif;">
  <defs>
    <clipPath id="brandBarClip">
      <rect x="24" y="24" width="12" height="${S-48}" rx="6" />
    </clipPath>
  </defs>

  <!-- ベース（70%） -->
  <rect width="${$}" height="${S}" fill="${t.bgColor}" />
  <rect x="24" y="24" width="${$-48}" height="${S-48}" rx="24" fill="${t.surfaceColor}" stroke="${t.borderColor}" stroke-width="1.5" />

  <!-- 左端カラーバー: 1位（メイン）/ 2位（サブ）/ 3位（差し色）の比率配分 -->
  <g clip-path="url(#brandBarClip)">
    <rect x="24" y="24" width="12" height="440" fill="${t.primaryColor}" />
    <rect x="24" y="464" width="12" height="147" fill="${t.secondaryColor}" />
    <rect x="24" y="611" width="12" height="40" fill="${t.tertiaryColor}" />
  </g>

  <!-- ヘッダー -->
  <g>
    ${Ce}
    <text x="${zt}" y="${Ft?84:94}" fill="${t.inkColor}" font-size="${we}" font-weight="800" letter-spacing="-0.02em">${_(kt)}</text>
    ${Ft?`<text x="${zt}" y="112" fill="${t.mutedInkColor}" font-size="13.5" font-weight="600">${Ft}</text>`:""}

    <!-- Primary / Secondary バッジ（1位: メイン） -->
    <rect x="708" y="52" width="236" height="62" rx="14" fill="${t.accentColor}" fill-opacity="0.14" stroke="${t.accentColor}" stroke-width="1.5" />
    <text x="726" y="74" fill="${t.mutedInkColor}" font-size="12.5" font-weight="700">${_(h.primary)} / ${_(h.secondary)} · CONF ${Math.round(h.confidence*100)}%</text>
    <text x="726" y="102" fill="${t.accentColor}" font-size="21.5" font-weight="800">${_(le(h.primary))}</text>

    <!-- 推奨音域バッジ（2位: サブ） -->
    <rect x="958" y="52" width="166" height="62" rx="14" fill="${t.secondaryAccentColor}" fill-opacity="0.12" stroke="${t.secondaryAccentColor}" stroke-opacity="0.65" stroke-width="1.4" />
    <text x="974" y="75" fill="${t.mutedInkColor}" font-size="12" font-weight="700">${w?"RANGE · 単音階目安":"RANGE · 実用目安"}</text>
    <text x="974" y="102" fill="${t.inkColor}" font-size="22" font-weight="800">${_(Dt)}</text>

    <!-- 抽出カラーチップ 3個（1位 / 2位 / 3位） -->
    <circle cx="1142" cy="64" r="9" fill="${t.primaryColor}" stroke="${t.borderColor}" stroke-width="1"><title>1位 メインカラー: ${t.primaryColor}</title></circle>
    <circle cx="1142" cy="84" r="9" fill="${t.secondaryColor}" stroke="${t.borderColor}" stroke-width="1"><title>2位 サブカラー: ${t.secondaryColor}</title></circle>
    <circle cx="1142" cy="104" r="9" fill="${t.tertiaryColor}" stroke="${t.borderColor}" stroke-width="1"><title>3位 差し色: ${t.tertiaryColor}</title></circle>

    <!-- ヘッダー下仕切り線（2位: サブ） -->
    <rect x="60" y="141" width="1088" height="2" rx="1" fill="${t.secondaryAccentColor}" fill-opacity="0.45" />
  </g>

  <!-- 左カラム: 5軸レーダー（1位: メイン）+ 縦長/高解像度サムネイルがある場合ポートレート枠 -->
  <g>
    <rect x="64" y="160" width="4" height="18" rx="2" fill="${t.primaryColor}" />
    <text x="76" y="176" fill="${t.inkColor}" font-size="18" font-weight="700">キャラクター特性</text>
    ${ve}
    ${ke}
    ${St.join("")}
    <polygon points="${Se}" fill="${t.accentColor}" fill-opacity="${Ie}" stroke="${t.accentColor}" stroke-width="${Me}" ${Le} />
    ${Pe}
    ${Ee}
  </g>

  <!-- 右カラム: バイポーラバー 4本（1位: メイン）+ 音域レンジ（2位: サブ） -->
  <g>
    <rect x="${I}" y="160" width="4" height="18" rx="2" fill="${t.primaryColor}" />
    <text x="${I+12}" y="176" fill="${t.inkColor}" font-size="18" font-weight="700">声質プロファイル</text>
    ${Ue}

    <rect x="${I}" y="${z-28}" width="4" height="16" rx="2" fill="${t.secondaryAccentColor}" />
    <text x="${I+12}" y="${z-14}" fill="${t.inkColor}" font-size="17" font-weight="700">音域レンジ（C3 – C6） <tspan font-size="12.5" font-weight="600" fill="${t.mutedInkColor}">破線: 実用目安 (±${v}半音)</tspan></text>
    <rect x="${I}" y="${z}" width="${B}" height="18" rx="9" fill="${t.bgColor}" stroke="${t.borderColor}" stroke-width="1" />
    ${Ne}
    <rect x="${qe.toFixed(1)}" y="${z+2}" width="${pt.toFixed(1)}" height="14" rx="7" fill="${t.secondaryAccentColor}" fill-opacity="0.92" />
    ${Te}
  </g>

  <!-- フッター -->
  <g>
    <line x1="60" y1="586" x2="1148" y2="586" stroke="${t.borderColor}" stroke-width="1" />
    <text x="64" y="616" fill="${t.inkColor}" font-size="15.5" font-weight="600">${_(We)}</text>
    <text x="64" y="639" fill="${t.mutedInkColor}" font-size="13">${_(_e)}</text>
    <circle cx="998" cy="622" r="3.5" fill="${t.tertiaryColor}" />
    <text x="1146" y="627" text-anchor="end" fill="${t.mutedInkColor}" font-size="13.5" font-weight="800" letter-spacing="0.06em">OTOINICA ${Ut}</text>
  </g>
</svg>`.trim()}async function to(o,e){const t=new Blob([o],{type:"image/svg+xml;charset=utf-8"}),n=URL.createObjectURL(t);try{const r=new Image;r.decoding="sync",await new Promise((d,p)=>{r.onload=()=>d(),r.onerror=()=>p(new Error("SVGの画像変換に失敗しました")),r.src=n});const i=document.createElement("canvas");i.width=1200,i.height=675;const a=i.getContext("2d");if(!a)throw new Error("Canvas 2D コンテキストを取得できませんでした");a.drawImage(r,0,0,1200,675);const s=i.toDataURL("image/png"),l=document.createElement("a");l.href=s,l.download=e,document.body.appendChild(l),l.click(),document.body.removeChild(l)}finally{URL.revokeObjectURL(n)}}function L(o,e,t){return Math.min(t,Math.max(e,o))}function E({r:o,g:e,b:t}){const n=r=>L(Math.round(r),0,255).toString(16).padStart(2,"0");return`#${n(o)}${n(e)}${n(t)}`}function lt(o){const e=o.replace("#",""),t=parseInt(e,16);return{r:t>>16&255,g:t>>8&255,b:t&255}}function bt({r:o,g:e,b:t}){const n=o/255,r=e/255,i=t/255,a=Math.max(n,r,i),s=Math.min(n,r,i),l=(a+s)/2;let d=0,p=0;if(a!==s){const g=a-s;switch(p=l>.5?g/(2-a-s):g/(a+s),a){case n:d=(r-i)/g+(r<i?6:0);break;case r:d=(i-n)/g+2;break;default:d=(n-r)/g+4;break}d*=60}return{h:d,s:p,l}}function A({h:o,s:e,l:t}){const n=(o%360+360)%360/360;if(e===0){const s=t*255;return{r:s,g:s,b:s}}const r=t<.5?t*(1+e):t+e-t*e,i=2*t-r,a=s=>{let l=s;return l<0&&(l+=1),l>1&&(l-=1),l<1/6?i+(r-i)*6*l:l<1/2?r:l<2/3?i+(r-i)*(2/3-l)*6:i};return{r:a(n+1/3)*255,g:a(n)*255,b:a(n-1/3)*255}}function Kt({r:o,g:e,b:t}){const n=r=>{const i=r/255;return i<=.03928?i/12.92:Math.pow((i+.055)/1.055,2.4)};return .2126*n(o)+.7152*n(e)+.0722*n(t)}function de(o,e){const t=Kt(lt(o)),n=Kt(lt(e)),r=Math.max(t,n),i=Math.min(t,n);return(r+.05)/(i+.05)}function Jt(o,e){const t=e?["#111827","#0b0f19","#000000"]:["#f8fafc","#f1f5f9","#ffffff"];for(const n of t)if(de(o,n)>=4.5)return n;return e?"#000000":"#ffffff"}const eo={L:"#5b8def",G:"#3db4a4",F:"#7b6fe0",B:"#e28a58",M:"#5d6f89"};function oo(o,e){const t=Math.abs(o-e)%360;return t>180?360-t:t}function Bt(o){const e=bt(lt(o)),t=E(A({h:(e.h+36)%360,s:L(e.s*.85,.35,.78),l:L(e.l+.08,.35,.68)})),n=E(A({h:(e.h+195)%360,s:L(e.s*.9,.45,.85),l:L(e.l,.42,.62)}));return{primary:o,secondary:t,tertiary:n}}function $t(o,e,t,n=3.6){const r=bt(lt(o));let i=L(r.s,.38,.85),a=t==="dark"?L(r.l,.56,.78):L(r.l,.28,.52),s=E(A({h:r.h,s:i,l:a}));for(let l=0;l<12;l++){if(de(e,s)>=n)return s;a=t==="dark"?L(a+.04,.1,.92):L(a-.04,.12,.9),i=L(i+.02,.38,.9),s=E(A({h:r.h,s:i,l:a}))}return s}function ue(o,e){const t=o.primary,n=bt(lt(t));if(e==="dark"){const g=E(A({h:n.h,s:L(n.s*.28,.1,.26),l:.12})),h=E(A({h:n.h,s:L(n.s*.25,.08,.22),l:.17})),f=E(A({h:n.h,s:L(n.s*.22,.08,.2),l:.27})),b=$t(t,h,e,3.8),$=$t(o.secondary,h,e,3.2),S=Jt(g,!1),y=E(A({h:n.h,s:.14,l:.72}));return{primaryColor:t,secondaryColor:o.secondary,tertiaryColor:o.tertiary,accentColor:b,secondaryAccentColor:$,bgColor:g,inkColor:S,mutedInkColor:y,surfaceColor:h,borderColor:f}}const r=E(A({h:n.h,s:L(n.s*.35,.08,.28),l:.96})),i=E(A({h:n.h,s:L(n.s*.2,.04,.16),l:.99})),a=E(A({h:n.h,s:L(n.s*.24,.08,.2),l:.85})),s=$t(t,i,e,3.8),l=$t(o.secondary,i,e,3.2),d=Jt(r,!0),p=E(A({h:n.h,s:.15,l:.38}));return{primaryColor:t,secondaryColor:o.secondary,tertiaryColor:o.tertiary,accentColor:s,secondaryAccentColor:l,bgColor:r,inkColor:d,mutedInkColor:p,surfaceColor:i,borderColor:a}}function he(o,e){return ue(Bt(o),e)}function no(o,e){const t=eo[o]??"#5b8def";return he(t,e)}function ro(o){const e=Bt("#5b8def"),t=64,n=document.createElement("canvas");n.width=t,n.height=t;const r=n.getContext("2d");if(!r)return e;r.clearRect(0,0,t,t),r.drawImage(o,0,0,t,t);const{data:i}=r.getImageData(0,0,t,t),a=24,s=Array.from({length:a},(h,f)=>({idx:f,weight:0,count:0,rSum:0,gSum:0,bSum:0}));for(let h=0;h<i.length;h+=4){const f=i[h],b=i[h+1],$=i[h+2];if(i[h+3]<128)continue;const y=bt({r:f,g:b,b:$});if(y.l>.92||y.l<.03||y.s<.16||y.l<.08&&y.s<.22)continue;const u=y.h>=8&&y.h<=52&&y.l>=.58&&f>b&&b>$,x=.75+y.s*1.25,C=y.l>.85||y.l<.06?.55:1,O=u?.1:1,w=x*C*O,P=Math.floor(y.h/(360/a))%a,v=s[P];v.weight+=w,v.count+=1,v.rSum+=f*w,v.gSum+=b*w,v.bSum+=$*w}const l=s.map((h,f)=>{const b=s[(f-1+a)%a],$=s[(f+1)%a],S=h.weight+b.weight*.45+$.weight*.45,y=h.weight>=b.weight&&h.weight>=$.weight,u=h.weight,x=u>0?h.rSum/u:0,C=u>0?h.gSum/u:0,O=u>0?h.bSum/u:0,w=E({r:x,g:C,b:O}),P=(f+.5)*(360/a);return{idx:f,hue:P,weight:S,rawWeight:h.weight,isPeak:y,hex:w}});l.sort((h,f)=>h.isPeak!==f.isPeak?h.isPeak?-1:1:f.weight-h.weight);const d=[],p=(h,f)=>{for(const b of l){if(d.length>=3)break;b.rawWeight<=0||b.weight<f||d.some($=>oo($.hue,b.hue)<h)||d.push(b)}};if(p(38,.5),d.length<3&&p(22,.5),d.length===0)return e;const g=Bt(d[0].hex);return{primary:d[0].hex,secondary:d[1]?.hex??g.secondary,tertiary:d[2]?.hex??g.tertiary}}const io=101010256,so=33639248,ao=67324752,co=new TextDecoder("utf-8",{fatal:!1});let wt=null;try{wt=new TextDecoder("shift_jis",{fatal:!1})}catch{wt=null}function lo(o,e){return e||!wt?co.decode(o):wt.decode(o)}function uo(o){const e=o.toLowerCase();if(!e||e.endsWith("/")||e.startsWith("__macosx/")||e.includes("/__macosx/"))return!1;const t=e.split("/").pop()??e;return t==="oto.ini"||t==="prefix.map"||t==="character.yaml"||t==="character.yml"||t==="character.txt"||e.endsWith(".frq")||e.endsWith(".wav")||/\.(png|jpe?g|webp|bmp)$/i.test(e)}function ho(o,e){const t=Math.max(0,e-65557);for(let n=e-22;n>=t;n--)if(o.getUint32(n,!0)===io)return n;return-1}async function po(o){if(typeof DecompressionStream>"u")throw new Error("このブラウザは ZIP の自動展開（DecompressionStream）に対応していません。フォルダを解凍して読み込んでください。");const e=new Uint8Array(o.byteLength);e.set(o);const t=new Blob([e]).stream().pipeThrough(new DecompressionStream("deflate-raw")),n=await new Response(t).arrayBuffer();return new Uint8Array(n)}function te(o,e,t){const n=o.split("/").pop()??o;let r;t&&e.byteOffset===0&&e.byteLength===e.buffer.byteLength?r=e.buffer:(r=new ArrayBuffer(e.byteLength),new Uint8Array(r).set(e));const i=new File([r],n);return Object.defineProperty(i,"webkitRelativePath",{value:o,enumerable:!0,configurable:!0}),i}async function fo(o,e){const t=await o.arrayBuffer(),n=new Uint8Array(t),r=new DataView(t),i=ho(r,n.byteLength);if(i<0)throw new Error("有効な ZIP ファイルとして読み込めませんでした。");const a=r.getUint16(i+10,!0),s=r.getUint32(i+16,!0);if(s===4294967295)throw new Error("ZIP64（大容量ZIP）にはまだ対応していません。解凍してフォルダから読み込んでください。");const l=[];let d=s;for(let u=0;u<a&&!(d+46>n.byteLength||r.getUint32(d,!0)!==so);u++){const x=r.getUint16(d+8,!0),C=r.getUint16(d+10,!0),O=r.getUint32(d+20,!0),w=r.getUint16(d+28,!0),P=r.getUint16(d+30,!0),v=r.getUint16(d+32,!0),W=r.getUint32(d+42,!0),V=n.subarray(d+46,d+46+w),tt=lo(V,(x&2048)!==0).replace(/\\/g,"/").replace(/^\/+/,"");uo(tt)&&l.push({path:tt,method:C,compressedSize:O,localHeaderOffset:W}),d+=46+w+P+v}const p=new Array(l.length).fill(null),g=16;let h=0,f=0;const b=async()=>{for(;;){const u=h++;if(u>=l.length)break;const x=l[u],C=x.localHeaderOffset;if(C+30<=n.byteLength&&r.getUint32(C,!0)===ao){const O=r.getUint16(C+26,!0),w=r.getUint16(C+28,!0),P=C+30+O+w,v=P+x.compressedSize;if(v<=n.byteLength){const W=n.subarray(P,v);if(x.method===0)p[u]=te(x.path,W,!1);else if(x.method===8){const V=await po(W);p[u]=te(x.path,V,!0)}}}f++,e&&(f%25===0||f===l.length)&&e(f,l.length)}},$=[],S=Math.min(g,l.length);for(let u=0;u<S;u++)$.push(b());await Promise.all($);const y=p.filter(u=>u!==null);if(y.length===0)throw new Error("ZIP 内に読み込める音源ファイル（oto.ini / .wav / .frq など）が見つかりませんでした。");return y}const mo=[{hex:"#3d7a8a",label:"ティールブルー"},{hex:"#5b8def",label:"スカイブルー"},{hex:"#7b6fe0",label:"ラベンダー"},{hex:"#d96b83",label:"ローズピンク"},{hex:"#e28a58",label:"コーラルオレンジ"},{hex:"#3fa37c",label:"ミントグリーン"}],go={singerName:"サンプル音源",emotions:[{name:"通常",minMidi:55,maxMidi:76,medianHz:330,entryCount:120,bipolar:{pitchBand:.18,texture:.25,clarity:.42,brightness:.15,attack:.12},radar:{power:.56,quirk:.34,highRangeFit:.68,lowRangeFit:.55,expressionSpan:.62},recommendedRange:"G3 – E5"},{name:"強",minMidi:58,maxMidi:79,medianHz:392,entryCount:96,bipolar:{pitchBand:.38,texture:.48,clarity:.35,brightness:.42,attack:.46},radar:{power:.84,quirk:.42,highRangeFit:.81,lowRangeFit:.42,expressionSpan:.62},recommendedRange:"A#3 – G5"},{name:"ウィスパー",minMidi:53,maxMidi:72,medianHz:294,entryCount:84,bipolar:{pitchBand:.02,texture:-.62,clarity:.52,brightness:-.24,attack:-.45},radar:{power:.3,quirk:.48,highRangeFit:.54,lowRangeFit:.66,expressionSpan:.62},recommendedRange:"F3 – C5"}],classification:{primary:"G1",secondary:"B1",confidence:.72},anomalies:[],warnings:["現在はサンプル表示中です。右上の「1. 音源をよみこむ」からフォルダや ZIP を選ぶと、あなたの音源でカードを作れます。"],summary:{totalWavCount:0,sampledWavCount:0,totalFrqCount:0,totalOtoEntries:0,encodingFallbacks:[]}};function yo(o,e){const t=[["L",.72,.45,.25],["G",.35,.3,.2],["F",-.05,-.15,.05],["B",.15,.05,0],["M",-.45,-.25,.1]],n=(p,g,h)=>Math.min(h,Math.max(g,p)),r=[];for(const[p,g,h,f]of t){const b=[{s:1,tex:n(f+.3,-1,1),bri:h,pwr:.55,qrk:.28},{s:2,tex:n(f+.4,-1,1),bri:n(h+.15,-1,1),pwr:.85,qrk:.35},{s:3,tex:-.45,bri:n(h-.15,-1,1),pwr:.28,qrk:.32},{s:4,tex:f,bri:h,pwr:.58,qrk:.78}];for(const $ of b){const S=(o.pitchBand-g)*1.45,y=(o.texture-$.tex)*.95,u=(o.brightness-$.bri)*.85,x=(e.power-$.pwr)*1.25,C=(e.quirk-$.qrk)*1.35;r.push({dist:Math.sqrt(S*S+y*y+u*u+x*x+C*C),code:`${p}${$.s}`})}}r.sort((p,g)=>p.dist-g.dist);const i=r[0].dist,a=r[1].dist,s=n((a-i)/(i+a+1e-6),0,1),l=n(1/(1+i*.9),0,1),d=n(s*.45+l*.55,.15,.98);return{primary:r[0].code,secondary:r[1].code,confidence:Math.round(d*1e3)/1e3}}function $o(o){if(o.emotions.length===0)return{pitchBand:0,texture:0,clarity:0,brightness:0,attack:0};const e=o.emotions.length;return{pitchBand:o.emotions.reduce((t,n)=>t+n.bipolar.pitchBand,0)/e,texture:o.emotions.reduce((t,n)=>t+n.bipolar.texture,0)/e,clarity:o.emotions.reduce((t,n)=>t+n.bipolar.clarity,0)/e,brightness:o.emotions.reduce((t,n)=>t+n.bipolar.brightness,0)/e,attack:o.emotions.reduce((t,n)=>t+n.bipolar.attack,0)/e}}function xo(o){if(o.emotions.length===0)return{power:.5,quirk:.3,highRangeFit:.5,lowRangeFit:.5,expressionSpan:.3};const e=o.emotions.length;return{power:o.emotions.reduce((t,n)=>t+n.radar.power,0)/e,quirk:o.emotions.reduce((t,n)=>t+n.radar.quirk,0)/e,highRangeFit:o.emotions.reduce((t,n)=>t+n.radar.highRangeFit,0)/e,lowRangeFit:o.emotions.reduce((t,n)=>t+n.radar.lowRangeFit,0)/e,expressionSpan:o.emotions.reduce((t,n)=>t+n.radar.expressionSpan,0)/e}}const c={output:go,cropImage:!0,imageZoom:1,imageOffsetY:.08,theme:"light",extractedColors:null,customPrimaryColor:null,standeeDataUrl:void 0,standeeMeta:void 0,isCustomImage:!1,lastFolderFiles:[],hasLoadedSource:!1,anomalyFilter:"ALL",currentSvg:"",busy:!1},wo=document.querySelector("#app");wo.innerHTML=`
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">♪</span>
        <div>
          <div class="title-row">
            <h1>オトイニカ</h1>
            <span class="version-badge">${Ut}</span>
          </div>
          <p class="subtitle">UTAU音源の声質を、配布・紹介にすぐ使える1枚のカードに。</p>
        </div>
      </div>
      <div class="privacy-pill">サーバー送信なし・ブラウザ完結</div>
    </header>

    <section class="highlights" aria-label="オトイニカの特長">
      <div class="highlight-item">
        <strong>配布前の音源がそのまま使える</strong>
        <span>フォルダでも ZIP でも読み込みOK。元ファイルは変更せず、外部へも送りません。</span>
      </div>
      <div class="highlight-item">
        <strong>声質と音域を自動でカード化</strong>
        <span>立ち絵の色に合う1200×675のPNGを作成。色や画像のトリミングもその場で調整できます。</span>
      </div>
      <div class="highlight-item">
        <strong>うっかりミスも一緒にチェック</strong>
        <span><code>oto.ini</code> の重複やリンク切れ、<code>.frq</code> の周波数飛びを配布前にまとめて確認できます。</span>
      </div>
    </section>

    <div id="statusBar" class="status-bar" data-mode="idle">
      準備OK — 右上の「1. 音源をよみこむ」から音源フォルダまたは ZIP を選んでください。
    </div>

    <main class="workspace">
      <section class="preview-panel">
        <div id="cardPreview" class="card-preview"></div>
        <div class="summary-strip" id="summaryStrip"></div>
      </section>

      <aside class="control-panel" id="controlPanel">
        <div class="panel-card" id="dropZone">
          <div class="step-head">
            <span class="step-num">1</span>
            <h2>音源をよみこむ</h2>
          </div>
          <div class="input-row">
            <label class="btn secondary file-btn">
              フォルダを選択
              <input id="folderInput" type="file" webkitdirectory directory multiple hidden />
            </label>
            <label class="btn secondary file-btn">
              ZIP を選択
              <input id="zipInput" type="file" accept=".zip,.uar,application/zip" hidden />
            </label>
          </div>
          <p class="hint">
            ZIP のドラッグ＆ドロップにも対応しています。<br />
            複数フォルダに分かれた統合音源（表情・音階別）もまとめて解析できます。
          </p>
        </div>

        <details class="panel-card collapsible">
          <summary class="step-head collapsible-head">
            <span class="step-num">2</span>
            <h2>立ち絵・アイコン</h2>
            <span class="step-meta">変えたい時だけ</span>
            <span class="chevron" aria-hidden="true"></span>
          </summary>
          <div class="collapsible-body">
            <label class="btn ghost file-btn full-width">
              画像を差し替える
              <input id="imageInput" type="file" accept="image/*" hidden />
            </label>
            <p id="imageNote" class="hint">音源内の画像は自動で読み込みます。別の立ち絵やアイコンに変更したいときに使ってください。</p>
            <label class="checkbox-row">
              <input id="cropImageToggle" type="checkbox" checked />
              <span>枠いっぱいに大きく切り抜く</span>
            </label>
            <div class="slider-group">
              <label class="slider-row">
                <span>ズーム</span>
                <input id="imageZoomSlider" type="range" min="1" max="2.2" step="0.02" value="1.00" />
                <code id="val-imageZoom">1.00x</code>
              </label>
              <label class="slider-row">
                <span>上下位置</span>
                <input id="imageOffsetYSlider" type="range" min="0" max="1" step="0.02" value="0.08" />
                <code id="val-imageOffsetY">8%</code>
              </label>
            </div>
          </div>
        </details>

        <details class="panel-card collapsible">
          <summary class="step-head collapsible-head">
            <span class="step-num">3</span>
            <h2>テーマカラー</h2>
            <span class="step-meta">変えたい時だけ</span>
            <span class="chevron" aria-hidden="true"></span>
          </summary>
          <div class="collapsible-body">
            <div class="segmented" role="group" aria-label="カードの明るさ">
              <button id="themeLightBtn" class="seg-btn active" type="button">ライトカード</button>
              <button id="themeDarkBtn" class="seg-btn" type="button">ダークカード</button>
            </div>
            <div class="color-picker-row">
              <label class="field-inline" for="customColorInput">
                <span>メイン色</span>
                <input id="customColorInput" type="color" value="#3d7a8a" />
              </label>
              <button id="resetColorBtn" class="btn tiny ghost" type="button">自動に戻す</button>
            </div>
            <div class="swatches" id="colorSwatches" aria-label="おすすめカラー">
              ${mo.map(o=>`<button type="button" class="swatch" data-hex="${o.hex}" title="${o.label}" style="background:${o.hex};"></button>`).join("")}
            </div>
            <p class="hint">サブカラー・差し色はメイン色に合わせて自動で調和させます。</p>
          </div>
        </details>

        <div class="panel-card save-card">
          <div class="step-head">
            <span class="step-num">4</span>
            <h2>カードを保存</h2>
          </div>
          <button id="exportPngBtn" class="btn primary full-width" type="button">
            PNGを保存 (1200×675)
          </button>
          <p class="hint">配布ページのサムネイルやSNSでの音源紹介にそのまま使えるサイズです。</p>
        </div>
      </aside>
    </main>

    <section class="diagnostics-panel">
      <div class="panel-head-row">
        <div>
          <h2>配布前チェック（構造・<code>.frq</code> 検査レポート）</h2>
          <p class="section-sub">設定ミスや周波数ファイルの異常を自動で拾い上げます。配布前の最終確認にどうぞ。</p>
        </div>
        <select id="anomalyFilter" class="select compact" aria-label="異常コードで絞り込み">
          <option value="ALL">すべて表示</option>
          <option value="error">エラーのみ</option>
          <option value="DUP_ALIAS">エイリアス重複 (DUP_ALIAS)</option>
          <option value="MISSING_FILE">ファイル欠落 (MISSING_FILE)</option>
          <option value="WAV_MISMATCH">WAV形式不一致 (WAV_MISMATCH)</option>
          <option value="FRQ_OCTAVE">オクターブ誤認 (FRQ_OCTAVE)</option>
          <option value="FRQ_JUMP">急な周波数飛び (FRQ_JUMP)</option>
          <option value="FRQ_SILENCE">無音・欠損 (FRQ_SILENCE)</option>
        </select>
      </div>
      <div id="warningsList" class="warnings-list"></div>
      <div id="anomalyTableWrap" class="anomaly-table-wrap"></div>
    </section>

    <footer class="site-footer">
      <span>オトイニカ ${Ut}</span>
      <span>UTAU音源制作者のための、静かでやさしいカード作成・検査ツール</span>
    </footer>
  </div>
`;const ee=document.querySelector("#statusBar"),bo=document.querySelector("#cardPreview"),Co=document.querySelector("#summaryStrip"),J=document.querySelector("#dropZone"),Rt=document.querySelector("#folderInput"),At=document.querySelector("#zipInput"),Ot=document.querySelector("#imageInput"),Nt=document.querySelector("#imageNote"),oe=document.querySelector("#cropImageToggle"),ne=document.querySelector("#imageZoomSlider"),re=document.querySelector("#imageOffsetYSlider"),pe=document.querySelector("#themeLightBtn"),fe=document.querySelector("#themeDarkBtn"),qt=document.querySelector("#customColorInput"),vo=document.querySelector("#resetColorBtn"),me=document.querySelector("#colorSwatches"),ko=document.querySelector("#exportPngBtn"),ie=document.querySelector("#anomalyFilter"),se=document.querySelector("#warningsList"),ae=document.querySelector("#anomalyTableWrap");function So(){const o=globalThis.__OTOINICA_WORKER_CODE__;if(o&&o.length>0){const e=new Blob([o],{type:"text/javascript"}),t=URL.createObjectURL(e);return new Worker(t)}return new Worker(new URL(""+new URL("worker-DDJt-WLo.js",import.meta.url).href,import.meta.url),{type:"module"})}const ge=So();function U(o,e="idle"){ee.textContent=o,ee.dataset.mode=e}function ye(){const o=c.output.summary,e=c.output.anomalies.filter(n=>n.severity==="error").length,t=c.output.anomalies.filter(n=>n.severity==="warn").length;Co.innerHTML=`
    <div class="stat"><span class="stat-label">WAV ファイル</span><strong>${o?.totalWavCount??0}</strong></div>
    <div class="stat"><span class="stat-label">解析サンプル</span><strong>${o?.sampledWavCount??0}</strong></div>
    <div class="stat"><span class="stat-label">.frq ファイル</span><strong>${o?.totalFrqCount??0}</strong></div>
    <div class="stat"><span class="stat-label">oto エントリ</span><strong>${o?.totalOtoEntries??0}</strong></div>
    <div class="stat"><span class="stat-label">エラー / 警告</span><strong>${e} / ${t}</strong></div>
  `}function Tt(){c.output.warnings.length>0?se.innerHTML=c.output.warnings.map(t=>`<div class="warn-chip">${xt(t)}</div>`).join(""):se.innerHTML="";const o=c.anomalyFilter,e=c.output.anomalies.filter(t=>o==="ALL"?!0:o==="error"?t.severity==="error":t.code===o);if(e.length===0){const t=c.hasLoadedSource?"該当するエラーや警告は見つかりませんでした。":"音源を読み込むと、ここに検査結果が表示されます。";ae.innerHTML=`<p class="empty-msg">${t}</p>`;return}ae.innerHTML=`
    <table class="anomaly-table">
      <thead>
        <tr>
          <th>種別</th>
          <th>コード</th>
          <th>ファイル</th>
          <th>エイリアス</th>
          <th>内容</th>
        </tr>
      </thead>
      <tbody>
        ${e.slice(0,200).map(t=>`
          <tr>
            <td><span class="sev sev-${t.severity}">${t.severity==="error"?"ERROR":"WARN"}</span></td>
            <td><code>${t.code}</code></td>
            <td class="path-cell">${xt(t.path)}</td>
            <td>${t.alias?xt(t.alias):"-"}</td>
            <td>${xt(t.detail)}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
    ${e.length>200?`<p class="hint">先頭 200 件を表示しています（全 ${e.length} 件）。</p>`:""}
  `}function xt(o){return o.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function Mo(o){return c.customPrimaryColor?he(c.customPrimaryColor,c.theme):c.extractedColors?ue(c.extractedColors,c.theme):no(o,c.theme)}function Lo(o){/^#[0-9a-fA-F]{6}$/.test(o)&&(qt.value=o.toLowerCase());const e=c.customPrimaryColor?.toLowerCase()??"";me.querySelectorAll(".swatch").forEach(t=>{t.classList.toggle("active",(t.dataset.hex??"").toLowerCase()===e)})}function N(){const o=$o(c.output),e=xo(c.output),t=yo(o,e),n=t.primary[0],r=Mo(n);Lo(r.primaryColor),c.currentSvg=Je({output:c.output,palette:r,showOverlay:!0,cropImage:c.cropImage,imageZoom:c.imageZoom,imageOffsetY:c.imageOffsetY,displayBipolar:o,displayRadar:e,baseBipolar:o,baseRadar:e,classification:t,standeeDataUrl:c.standeeDataUrl,standeeMeta:c.standeeMeta}),bo.innerHTML=c.currentSvg}function ce(o){const e=o.webkitRelativePath;return(e&&e.length>0?e:o.name).replace(/\\/g,"/").replace(/^\/+/,"")}function Io(o,e,t){if(o.length===0)return;const n=s=>/\.(png|jpe?g|webp|bmp)$/i.test(s);if(e){const s=e.replace(/\\/g,"/").replace(/^\/+/,"").toLowerCase(),l=o.find(p=>ce(p).toLowerCase()===s);if(l)return l;const d=s.split("/").pop();if(d){const p=o.find(g=>g.name.toLowerCase()===d);if(p)return p}}const r=o.map(s=>{const l=ce(s);return{file:s,rel:l,depth:l.split("/").length}}).filter(s=>n(s.rel));if(r.length===0)return;const i=Math.min(...r.map(s=>s.depth)),a=r.filter(s=>s.depth===i);return a.sort((s,l)=>{const d=(s.file.name.includes(t)?2:0)+(s.file.name.includes("透過")?0:1),p=(l.file.name.includes(t)?2:0)+(l.file.name.includes("透過")?0:1);return d!==p?p-d:s.rel.localeCompare(l.rel)}),a[0].file}function Fo(o,e){const t=o.naturalWidth,n=o.naturalHeight;if(t<4||n<4)return{dataUrl:e,width:t,height:n,trimmed:!1};try{const r=document.createElement("canvas");r.width=t,r.height=n;const i=r.getContext("2d",{willReadFrequently:!0});if(!i)return{dataUrl:e,width:t,height:n,trimmed:!1};i.drawImage(o,0,0);const{data:a}=i.getImageData(0,0,t,n),s=16;let l=t,d=n,p=-1,g=-1,h=!1;const f=t*n>6e5?2:1;for(let w=0;w<n;w+=f){const P=w*t*4;for(let v=0;v<t;v+=f)a[P+v*4+3]<=s?h=!0:(v<l&&(l=v),v>p&&(p=v),w<d&&(d=w),w>g&&(g=w))}if(!h||p<=l||g<=d)return{dataUrl:e,width:t,height:n,trimmed:!1};const b=Math.round((p-l)*.02),$=Math.round((g-d)*.02),S=Math.max(0,l-b),y=Math.max(0,d-$),u=Math.min(t-S,p-l+1+b*2),x=Math.min(n-y,g-d+1+$*2);if(u*x>=t*n*.95)return{dataUrl:e,width:t,height:n,trimmed:!1};const C=document.createElement("canvas");C.width=u,C.height=x;const O=C.getContext("2d");return O?(O.drawImage(o,S,y,u,x,0,0,u,x),{dataUrl:C.toDataURL("image/png"),width:u,height:x,trimmed:!0}):{dataUrl:e,width:t,height:n,trimmed:!1}}catch{return{dataUrl:e,width:t,height:n,trimmed:!1}}}function $e(o,e){const t=new FileReader;t.onload=()=>{const n=typeof t.result=="string"?t.result:void 0;if(!n)return;const r=new Image;r.onload=()=>{const i=Fo(r,n);c.standeeDataUrl=i.dataUrl,c.standeeMeta={width:i.width,height:i.height},c.extractedColors=ro(r),e&&(c.customPrimaryColor=null),c.isCustomImage=e,N(),Nt.textContent=`表示中の画像: ${o.name}${i.trimmed?"（余白を自動トリミング）":""}`;const a=e?"立ち絵・アイコンを差し替えました":`音源内の画像（${o.name}）を自動で読み込みました`;U(a,"ok")},r.src=n},t.readAsDataURL(o)}function _t(o,e){o.length!==0&&(c.lastFolderFiles=o,c.isCustomImage=!1,c.standeeDataUrl=void 0,c.standeeMeta=void 0,c.extractedColors=null,c.customPrimaryColor=null,c.busy=!0,Nt.textContent="音源内の画像を探しています…",U(`${e}: ${o.length} 件のファイルをスキャン中…`,"busy"),ge.postMessage({type:"analyze",files:o,wavSampleLimitPerEmotion:6}))}async function Po(o){if(!o||o.length===0)return;const e=Array.from(o);if(!e.some(n=>{const r=n.name.toLowerCase();return r.endsWith(".wav")||r==="oto.ini"})){const n=e.filter(r=>/\.uar$/i.test(r.name));if(n.length>=1){await Wt(n[0]);return}}_t(e,"フォルダ読込")}async function Wt(o){if(!o)return;const e=/\.uar$/i.test(o.name)?"UAR":"ZIP";c.busy=!0,U(`${e} を展開中: ${o.name}…`,"busy");try{const t=await fo(o,(n,r)=>{U(`${e} を展開中 (${n} / ${r})…`,"busy")});_t(t,`${e}読込 (${o.name})`)}catch(t){c.busy=!1,U(`${e} 読み込みエラー: ${t instanceof Error?t.message:String(t)}`,"error")}}ge.onmessage=o=>{const e=o.data;if(e.type==="progress"){const t=e.current!=null&&e.total!=null?` (${e.current} / ${e.total})`:"";U(`${e.stage}${t}`,"busy")}else if(e.type==="result"){if(c.busy=!1,c.hasLoadedSource=!0,c.output=e.output,ye(),Tt(),N(),!c.isCustomImage){const n=Io(c.lastFolderFiles,e.output.mainImagePath,e.output.singerName);n?$e(n,!1):Nt.textContent="音源内に画像が見つかりませんでした。ここから立ち絵やアイコンを追加できます。"}const t=(e.elapsedMs/1e3).toFixed(1);U(`カード完成！（${t}秒） — ${e.output.singerName} / 音源・表情 ${e.output.emotions.length} 種。右側から画像や色を差し替えて PNG で保存できます。`,"ok")}else e.type==="error"&&(c.busy=!1,U(`解析エラー: ${e.message}`,"error"))};Rt.addEventListener("change",()=>{Po(Rt.files),Rt.value=""});At.addEventListener("change",()=>{Wt(At.files?.[0]),At.value=""});J.addEventListener("dragover",o=>{o.preventDefault(),J.classList.add("drag-over")});J.addEventListener("dragleave",()=>{J.classList.remove("drag-over")});J.addEventListener("drop",o=>{o.preventDefault(),J.classList.remove("drag-over");const e=o.dataTransfer?.files;if(!(!e||e.length===0)){if(e.length===1&&/\.(zip|uar)$/i.test(e[0].name)){Wt(e[0]);return}_t(Array.from(e),"ドロップ読込")}});Ot.addEventListener("change",()=>{const o=Ot.files?.[0];o&&($e(o,!0),Ot.value="")});oe.addEventListener("change",()=>{c.cropImage=oe.checked,N()});ne.addEventListener("input",()=>{const o=parseFloat(ne.value);if(Number.isNaN(o))return;c.imageZoom=o;const e=document.querySelector("#val-imageZoom");e&&(e.textContent=`${o.toFixed(2)}x`),N()});re.addEventListener("input",()=>{const o=parseFloat(re.value);if(Number.isNaN(o))return;c.imageOffsetY=o;const e=document.querySelector("#val-imageOffsetY");e&&(e.textContent=`${Math.round(o*100)}%`),N()});function xe(o){c.theme=o,pe.classList.toggle("active",o==="light"),fe.classList.toggle("active",o==="dark"),N()}pe.addEventListener("click",()=>xe("light"));fe.addEventListener("click",()=>xe("dark"));qt.addEventListener("input",()=>{c.customPrimaryColor=qt.value,N()});me.addEventListener("click",o=>{const e=o.target;if(!(e instanceof HTMLButtonElement))return;const t=e.dataset.hex;t&&(c.customPrimaryColor=t,N())});vo.addEventListener("click",()=>{c.customPrimaryColor=null,N(),U(c.extractedColors?"立ち絵から自動抽出したテーマカラーに戻しました。":"声質タイプに合わせたデフォルトカラーに戻しました。","ok")});ie.addEventListener("change",()=>{c.anomalyFilter=ie.value,Tt()});ko.addEventListener("click",async()=>{if(!c.currentSvg)return;const o=(c.output.singerName||"otoinica").replace(/[\\/:*?"<>|]/g,"_").trim();try{await to(c.currentSvg,`${o}_card.png`),U(`PNG を保存しました: ${o}_card.png`,"ok")}catch(e){U(`PNG 保存に失敗しました: ${e instanceof Error?e.message:String(e)}`,"error")}});ye();Tt();N();
