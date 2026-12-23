(function () {
  "use strict";
  const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;};
  function field(parent,label,value,mode,change){const w=el("label","rc-cms-field");w.append(el("span","",label));const i=document.createElement(mode==="textarea"?"textarea":"input");if(mode!=="textarea")i.type=mode||"text";if(mode==="checkbox")i.checked=Boolean(value);else i.value=value==null?"":String(value);i.addEventListener("input",()=>change(mode==="checkbox"?i.checked:i.value));w.append(i);parent.append(w);}
  function init(){
    const source=document.getElementById("id_announcements");if(!source||!source.classList.contains("dashboard-announcements-source"))return;
    let rows;try{rows=JSON.parse(source.value||"[]");if(!Array.isArray(rows))throw new Error("invalid");}catch(_){source.before(el("p","errornote","ساختار اعلان‌های موجود معتبر نیست؛ برای محافظت از داده، ویرایشگر فعال نشد."));return;}
    if(rows.some(r=>!r||typeof r!=="object"||Array.isArray(r))){source.before(el("p","errornote","ساختار یکی از اعلان‌ها معتبر نیست؛ محتوا بازنویسی نشد."));return;}
    const root=el("section","rc-cms-editor");root.setAttribute("aria-label","مدیریت اعلان‌های داشبورد");root.append(el("p","help","اعلان‌ها فقط متن و پیوند امن دارند؛ آمار و مجوزها از دادهٔ سامانه محاسبه می‌شوند."));const cards=el("div","rc-cms-cards");root.append(cards);
    const sync=()=>{source.value=JSON.stringify(rows);source.dispatchEvent(new Event("change",{bubbles:true}));};
    function render(){cards.replaceChildren();rows.forEach((row,index)=>{
      const card=el("fieldset","rc-cms-card");card.append(el("legend","",`اعلان ${index+1}`));
      field(card,"شناسه",row.id,"text",v=>{row.id=v;sync();});field(card,"عنوان",row.title,"text",v=>{row.title=v;sync();});field(card,"متن",row.text,"textarea",v=>{row.text=v;sync();});field(card,"ترتیب",row.order||0,"number",v=>{row.order=Number(v)||0;sync();});field(card,"نمایش",row.visible!==false,"checkbox",v=>{row.visible=v;sync();});
      const tone=el("label","rc-cms-field");tone.append(el("span","","نوع اعلان"));const s=document.createElement("select");[["info","اطلاع‌رسانی"],["notice","توجه"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;s.append(o);});s.value=row.tone==="notice"?"notice":"info";s.addEventListener("change",()=>{row.tone=s.value;sync();});tone.append(s);card.append(tone);
      const link=row.link&&typeof row.link==="object"?row.link:{};const dest=link.destination&&typeof link.destination==="object"?link.destination:{};const next={...link,destination:{...dest}};
      field(card,"متن پیوند (اختیاری)",link.label,"text",v=>{if(v){next.label=v;row.link=next;}else delete row.link;sync();});
      const kind=el("label","rc-cms-field");kind.append(el("span","","نوع مقصد پیوند"));const d=document.createElement("select");[["route","مسیر داخلی"],["external","پیوند خارجی"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;d.append(o);});d.value=dest.type==="external"?"external":"route";kind.append(d);card.append(kind);
      field(card,"کلید مسیر یا URL",dest.route||dest.url||"","text",v=>{next.destination=d.value==="route"?{type:"route",route:v}:{type:"external",url:v};row.link=next;sync();});d.addEventListener("change",()=>{const v=dest.route||dest.url||"";next.destination=d.value==="route"?{type:"route",route:v}:{type:"external",url:v};if(link.label)row.link=next;sync();});
      const actions=el("div","rc-cms-buttons");[["↑",-1],["↓",1]].forEach(([label,delta])=>{const b=el("button","button",label);b.type="button";b.disabled=index+delta<0||index+delta>=rows.length;b.addEventListener("click",()=>{[rows[index],rows[index+delta]]=[rows[index+delta],rows[index]];sync();render();});actions.append(b);});const remove=el("button","button","حذف اعلان");remove.type="button";remove.addEventListener("click",()=>{rows.splice(index,1);sync();render();});actions.append(remove);card.append(actions);cards.append(card);
    });}
    const add=el("button","button default","افزودن اعلان");add.type="button";add.addEventListener("click",()=>{rows.push({id:`announcement-${Date.now()}`,title:"",text:"",tone:"info",order:rows.length,visible:true});sync();render();});root.append(add);source.before(root);source.hidden=true;document.getElementById("dashboardeditorial_form")?.addEventListener("submit",sync);render();
  }
  document.addEventListener("DOMContentLoaded",init);
})();
