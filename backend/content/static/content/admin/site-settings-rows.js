(function () {
  "use strict";
  const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;};
  function field(parent,label,value,type,change){const w=el("label","rc-cms-field");w.append(el("span","",label));const i=document.createElement("input");i.type=type||"text";if(type==="checkbox")i.checked=Boolean(value);else i.value=value==null?"":String(value);i.addEventListener("input",()=>change(type==="checkbox"?i.checked:i.value));w.append(i);parent.append(w);}
  function setup(id,kind){
    const source=document.getElementById(id);if(!source||!source.classList.contains("site-settings-rows-source"))return;
    let rows;try{rows=JSON.parse(source.value||"[]");if(!Array.isArray(rows))throw new Error("invalid");}catch(_){source.before(el("p","errornote","ساختار موجود معتبر نیست؛ ویرایشگر برای حفظ داده فعال نشد."));return;}
    if(rows.some(r=>!r||typeof r!=="object"||Array.isArray(r))){source.before(el("p","errornote","ردیف نامعتبر است؛ داده بدون تغییر باقی ماند."));return;}
    const root=el("section","rc-cms-editor");root.setAttribute("aria-label",kind==="social"?"پیوندهای شبکه‌های اجتماعی":"ساعات کاری");const cards=el("div","rc-cms-cards");root.append(cards);
    const sync=()=>{source.value=JSON.stringify(rows);source.dispatchEvent(new Event("change",{bubbles:true}));};
    function render(){cards.replaceChildren();rows.forEach((row,index)=>{const card=el("fieldset","rc-cms-card");card.append(el("legend","",`${kind==="social"?"پیوند اجتماعی":"ساعت کاری"} ${index+1}`));
      if(kind==="social"){
        field(card,"شناسه",row.id,"text",v=>{row.id=v;sync();});field(card,"عنوان نمایشی",row.label,"text",v=>{row.label=v;sync();});field(card,"URL (HTTPS، ایمیل یا تلفن)",row.url,"url",v=>{row.url=v;sync();});field(card,"شناسه آیکون",row.icon,"text",v=>{row.icon=v;sync();});
      }else{
        field(card,"روز",row.day,"text",v=>{row.day=v;sync();});field(card,"شروع (HH:MM)",row.opens,"time",v=>{row.opens=v;sync();});field(card,"پایان (HH:MM)",row.closes,"time",v=>{row.closes=v;sync();});field(card,"تعطیل",row.closed,"checkbox",v=>{row.closed=v;sync();});
      }
      field(card,"ترتیب",row.order||0,"number",v=>{row.order=Number(v)||0;sync();});if(kind==="social")field(card,"نمایش",row.visible!==false,"checkbox",v=>{row.visible=v;sync();});
      const actions=el("div","rc-cms-buttons");[["↑",-1],["↓",1]].forEach(([label,delta])=>{const b=el("button","button",label);b.type="button";b.disabled=index+delta<0||index+delta>=rows.length;b.addEventListener("click",()=>{[rows[index],rows[index+delta]]=[rows[index+delta],rows[index]];sync();render();});actions.append(b);});const remove=el("button","button","حذف ردیف");remove.type="button";remove.addEventListener("click",()=>{rows.splice(index,1);sync();render();});actions.append(remove);card.append(actions);cards.append(card);
    });}
    const add=el("button","button default",kind==="social"?"افزودن پیوند":"افزودن روز کاری");add.type="button";add.addEventListener("click",()=>{rows.push(kind==="social"?{id:`social-${Date.now()}`,label:"",url:"",icon:"",order:rows.length,visible:true}:{day:"",opens:"09:00",closes:"17:00",closed:false,order:rows.length});sync();render();});root.append(add);source.before(root);source.hidden=true;render();
  }
  document.addEventListener("DOMContentLoaded",()=>{setup("id_social_links","social");setup("id_business_hours","hours");});
})();
