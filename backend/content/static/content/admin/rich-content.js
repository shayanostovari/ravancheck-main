(function () {
  "use strict";
  const types = ["heading", "paragraph", "quote", "list", "image", "table", "callout", "video"];
  const labels = { heading: "عنوان", paragraph: "پاراگراف", quote: "نقل‌قول", list: "فهرست", image: "تصویر عمومی", table: "جدول", callout: "کادر اطلاع‌رسانی", video: "ویدئوی Aparat" };
  const el = (tag, cls, value) => { const n = document.createElement(tag); if (cls) n.className = cls; if (value !== undefined) n.textContent = value; return n; };
  function control(parent, label, value, mode, change) {
    const wrap = el("label", "rc-cms-field"); wrap.append(el("span", "", label));
    const input = document.createElement(mode === "textarea" ? "textarea" : "input");
    if (mode !== "textarea") input.type = mode === "url" ? "url" : "text";
    input.value = value == null ? "" : String(value); input.addEventListener("input", () => change(input.value)); wrap.append(input); parent.append(wrap);
  }
  function init() {
    const source = document.getElementById("id_body");
    if (!source || !source.classList.contains("rich-content-source")) return;
    let blocks;
    try { blocks = JSON.parse(source.value || "[]"); if (!Array.isArray(blocks)) throw new Error("invalid"); }
    catch (_) { source.before(el("p", "errornote", "بدنهٔ موجود قابل بازخوانی نیست؛ برای محافظت از محتوا، ویرایشگر فعال نشد.")); return; }
    if (blocks.some(b => !b || typeof b !== "object" || Array.isArray(b) || !types.includes(b.type))) {
      source.before(el("p", "errornote", "یک بلوک ناشناخته وجود دارد؛ برای محافظت از محتوا، ویرایشگر فعال نشد.")); return;
    }
    const root = el("section", "rc-cms-editor"); root.setAttribute("aria-label", "ویرایش ساخت‌یافتهٔ متن مقاله");
    root.append(el("p", "help", "بلوک‌های متن ساده را اضافه و جابه‌جا کنید. HTML، JavaScript و iframe دلخواه پشتیبانی نمی‌شوند."));
    const cards = el("div", "rc-cms-cards"); root.append(cards);
    const sync = () => { source.value = JSON.stringify(blocks); source.dispatchEvent(new Event("change", { bubbles: true })); };
    function render() {
      cards.replaceChildren();
      blocks.forEach((block, index) => {
        const card = el("fieldset", "rc-cms-card"); card.append(el("legend", "", `بلوک ${index + 1} · ${labels[block.type]}`));
        const typeLabel = el("label", "rc-cms-field"); typeLabel.append(el("span", "", "نوع بلوک")); const select = document.createElement("select");
        types.forEach(type => { const opt = document.createElement("option"); opt.value = type; opt.textContent = labels[type]; select.append(opt); });
        select.value = block.type; select.addEventListener("change", () => { block.type = select.value; sync(); render(); }); typeLabel.append(select); card.append(typeLabel);
        const text = (name, title, mode) => control(card, title, block[name], mode || "text", value => { block[name] = value; sync(); });
        if (block.type === "heading") { text("text", "عنوان"); const level = el("label", "rc-cms-field"); level.append(el("span", "", "سطح عنوان")); const selectLevel = document.createElement("select"); [[2,"عنوان سطح ۲"],[3,"عنوان سطح ۳"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;selectLevel.append(o);}); selectLevel.value = block.level === 3 ? "3" : "2"; selectLevel.addEventListener("change",()=>{block.level=Number(selectLevel.value);sync();}); level.append(selectLevel); card.append(level); }
        if (block.type === "paragraph") control(card, "متن پاراگراف", block.text || (Array.isArray(block.segments) ? block.segments.map(s => s.text || "").join("") : ""), "textarea", value => { block.text=value; delete block.segments; sync(); });
        if (block.type === "quote") { text("text", "متن نقل‌قول", "textarea"); text("cite", "منبع/گوینده"); }
        if (block.type === "list") { const value = Array.isArray(block.items) ? block.items.join("\n") : ""; control(card, "هر مورد در یک سطر", value, "textarea", v => { block.items = v.split(/\r?\n/).filter(item => item.length); sync(); }); const ordered = el("label", "rc-cms-field"); ordered.append(el("span", "", "فهرست شماره‌دار")); const check = document.createElement("input"); check.type="checkbox"; check.checked=Boolean(block.ordered); check.addEventListener("change",()=>{block.ordered=check.checked;sync();}); ordered.append(check); card.append(ordered); }
        if (block.type === "image") { const media = block.media && typeof block.media === "object" ? block.media : {}; control(card, "نشانی رسانهٔ عمومی", media.url, "url", v => { block.media = v ? { ...media, url: v } : null; sync(); }); control(card, "متن جایگزین", media.alt, "text", v => { if (block.media) { block.media.alt=v; sync(); } }); text("caption", "شرح تصویر"); }
        if (block.type === "table") { text("caption", "عنوان جدول"); control(card, "سرستون‌ها (با | جدا شوند)", (block.headers || []).join(" | "), "text", v => { block.headers=v.split("|").map(x=>x.trim()); sync(); }); control(card, "هر ردیف در یک سطر و خانه‌ها با | جدا شوند", (block.rows || []).map(r=>r.join(" | ")).join("\n"), "textarea", v => { block.rows=v.split(/\r?\n/).filter(Boolean).map(r=>r.split("|").map(x=>x.trim())); sync(); }); }
        if (block.type === "callout") { text("title", "عنوان کادر"); text("text", "متن کادر", "textarea"); const tone=el("label","rc-cms-field"); tone.append(el("span","","نوع کادر"));const s=document.createElement("select");[["info","اطلاع"],["note","یادداشت"],["warning","هشدار"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;s.append(o);});s.value=block.tone||"info";s.addEventListener("change",()=>{block.tone=s.value;sync();});tone.append(s);card.append(tone); }
        if (block.type === "video") { text("videoId", "شناسهٔ ویدئو در Aparat"); text("title", "عنوان ویدئو"); block.provider="aparat"; }
        const actions=el("div","rc-cms-buttons");
        [["↑",-1],["↓",1]].forEach(([label,delta])=>{const b=el("button","button",label);b.type="button";b.disabled=index+delta<0||index+delta>=blocks.length;b.addEventListener("click",()=>{[blocks[index],blocks[index+delta]]=[blocks[index+delta],blocks[index]];sync();render();});actions.append(b);});
        const remove=el("button","button","حذف بلوک");remove.type="button";remove.addEventListener("click",()=>{blocks.splice(index,1);sync();render();});actions.append(remove);card.append(actions);cards.append(card);
      });
    }
    const add=el("button","button default","افزودن بلوک");add.type="button";add.addEventListener("click",()=>{blocks.push({type:"paragraph",text:""});sync();render();});root.append(add);
    source.before(root);source.hidden=true;document.getElementById("article_form")?.addEventListener("submit",sync);render();
  }
  document.addEventListener("DOMContentLoaded", init);
})();
