(function () {
  "use strict";
  const types = ["hero", "trust", "features", "steps", "categories", "featuredAssessments", "plans", "clinic", "faq", "testimonials", "cta", "announcement"];
  const labels = { hero: "بخش آغازین", trust: "نوار اعتماد", features: "ویژگی‌ها", steps: "مراحل کار", categories: "دسته‌های آزمون", featuredAssessments: "آزمون‌های منتخب", plans: "پلن‌ها", clinic: "معرفی کلینیک", faq: "پرسش‌های متداول", testimonials: "دیدگاه‌ها", cta: "دعوت به اقدام", announcement: "اعلان" };
  const text = (value) => typeof value === "string" ? value : "";
  const element = (tag, cls, value) => { const node = document.createElement(tag); if (cls) node.className = cls; if (value !== undefined) node.textContent = value; return node; };
  function field(parent, label, value, type, onChange) {
    const wrap = element("label", "rc-cms-field"); wrap.append(element("span", "", label));
    const input = document.createElement(type === "textarea" ? "textarea" : "input");
    if (type !== "textarea") input.type = type || "text";
    if (type === "checkbox") input.checked = Boolean(value); else input.value = value == null ? "" : String(value);
    input.addEventListener("input", () => onChange(type === "checkbox" ? input.checked : input.value));
    wrap.append(input); parent.append(wrap); return input;
  }
  function actionEditor(parent, title, raw, update) {
    const action = raw && typeof raw === "object" ? raw : {};
    const dest = action.destination && typeof action.destination === "object" ? action.destination : {};
    const box = element("fieldset", "rc-cms-action"); box.append(element("legend", "", title));
    const next = { ...action, destination: { ...dest } };
    field(box, "متن دکمه", text(action.label), "text", value => { next.label = value; update(next); });
    const kind = element("label", "rc-cms-field"); kind.append(element("span", "", "نوع مقصد"));
    const select = document.createElement("select"); [["route", "مسیر داخلی"], ["external", "پیوند خارجی"]].forEach(([v, l]) => { const o = document.createElement("option"); o.value = v; o.textContent = l; select.append(o); });
    select.value = dest.type === "external" ? "external" : "route"; kind.append(select); box.append(kind);
    field(box, "مسیر یا URL", dest.route || dest.url || "", "text", value => { if (next.destination.type === "external") { next.destination.url = value; delete next.destination.route; } else { next.destination.route = value; delete next.destination.url; } update(next); });
    select.addEventListener("change", () => { const value = next.destination.route || next.destination.url || ""; next.destination = select.value === "external" ? { type: "external", url: value } : { type: "route", route: value }; update(next); });
    parent.append(box);
  }
  function render() {
    const source = document.getElementById("id_content");
    const kind = document.getElementById("id_kind");
    if (!source || !kind || kind.value !== "home") return;
    let rows;
    try { rows = JSON.parse(source.value || "[]"); if (!Array.isArray(rows)) throw new Error("invalid"); }
    catch (_) { const warning = element("p", "errornote", "ساختار محتوای موجود قابل بازخوانی نیست؛ برای حفظ داده، ویرایشگر ساخت‌یافته فعال نشد."); source.before(warning); return; }
    if (rows.some(row => !row || typeof row !== "object" || Array.isArray(row) || (row.items !== undefined && !Array.isArray(row.items)) || (Array.isArray(row.items) && row.items.some(item => !item || typeof item !== "object" || Array.isArray(item))))) {
      const warning = element("p", "errornote", "ساختار یکی از بخش‌ها یا موارد تکراری نامعتبر است؛ برای حفظ داده، ویرایشگر ساخت‌یافته فعال نشد."); source.before(warning); return;
    }
    const root = element("section", "rc-cms-editor");
    root.setAttribute("aria-label", "ویرایش ساخت‌یافته بخش‌های صفحه خانه");
    const intro = element("p", "help", "بخش‌ها را اضافه، جابه‌جا یا مخفی کنید. فیلدهای شناخته‌شده مطابق قرارداد فعلی وب‌سایت ذخیره می‌شوند."); root.append(intro);
    const cards = element("div", "rc-cms-cards"); root.append(cards);
    function sync() { source.value = JSON.stringify(rows); source.dispatchEvent(new Event("change", { bubbles: true })); }
    function draw() {
      cards.replaceChildren();
      rows.forEach((row, index) => {
        const card = element("fieldset", "rc-cms-card"); card.append(element("legend", "", `بخش ${index + 1}`));
        const typeWrap = element("label", "rc-cms-field"); typeWrap.append(element("span", "", "نوع بخش")); const select = document.createElement("select");
        types.forEach(type => { const option = document.createElement("option"); option.value = type; option.textContent = labels[type]; select.append(option); });
        select.value = types.includes(row.type) ? row.type : "hero"; select.addEventListener("change", () => { row.type = select.value; sync(); }); typeWrap.append(select); card.append(typeWrap);
        field(card, "شناسه", row.id, "text", value => { row.id = value; sync(); });
        ["eyebrow", "title", "subtitle", "description"].forEach(key => field(card, ({ eyebrow: "عنوان کوچک", title: "عنوان", subtitle: "زیرعنوان", description: "توضیحات" })[key], row[key], key === "description" ? "textarea" : "text", value => { row[key] = value; sync(); }));
        field(card, "ترتیب نمایش", row.order || 0, "number", value => { row.order = Number(value) || 0; sync(); });
        field(card, "نمایش", row.visible !== false, "checkbox", value => { row.visible = value; sync(); });
        field(card, "حداکثر موارد (اختیاری)", row.limit || "", "number", value => { if (value) row.limit = Number(value); else delete row.limit; sync(); });
        const image = row.image && typeof row.image === "object" ? row.image : {};
        field(card, "نشانی تصویر عمومی", image.url || "", "url", value => { row.image = value ? { ...image, url: value } : null; sync(); });
        field(card, "متن جایگزین تصویر", image.alt || "", "text", value => { row.image = row.image ? { ...row.image, alt: value } : null; sync(); });
        actionEditor(card, "دکمه اصلی", row.primaryAction, value => { row.primaryAction = value; sync(); });
        actionEditor(card, "دکمه دوم", row.secondaryAction, value => { row.secondaryAction = value; sync(); });
        const items = element("fieldset", "rc-cms-items"); items.append(element("legend", "", "موارد تکرارشونده"));
        if (!Array.isArray(row.items)) row.items = [];
        row.items.forEach((item, itemIndex) => {
          const itemBox = element("div", "rc-cms-item"); itemBox.append(element("strong", "", `مورد ${itemIndex + 1}`));
          ["title", "text", "label", "icon"].forEach(key => field(itemBox, ({ title: "عنوان", text: "متن", label: "برچسب", icon: "شناسه آیکون مجاز" })[key], item[key], key === "text" ? "textarea" : "text", value => { item[key] = value; sync(); }));
          field(itemBox, "ترتیب", item.order || 0, "number", value => { item.order = Number(value) || 0; sync(); });
          field(itemBox, "نمایش", item.visible !== false, "checkbox", value => { item.visible = value; sync(); });
          const remove = element("button", "button", "حذف مورد"); remove.type = "button"; remove.addEventListener("click", () => { row.items.splice(itemIndex, 1); sync(); draw(); }); itemBox.append(remove); items.append(itemBox);
        });
        const addItem = element("button", "button", "افزودن مورد"); addItem.type = "button"; addItem.addEventListener("click", () => { row.items.push({ id: `item-${Date.now()}`, order: row.items.length, visible: true }); sync(); draw(); }); items.append(addItem); card.append(items);
        const buttons = element("div", "rc-cms-buttons");
        [["↑", -1, "انتقال به بالا"], ["↓", 1, "انتقال به پایین"]].forEach(([caption, delta, title]) => { const b = element("button", "button", caption); b.type = "button"; b.title = title; b.disabled = index + delta < 0 || index + delta >= rows.length; b.addEventListener("click", () => { [rows[index], rows[index + delta]] = [rows[index + delta], rows[index]]; sync(); draw(); }); buttons.append(b); });
        const remove = element("button", "button", "حذف بخش"); remove.type = "button"; remove.addEventListener("click", () => { rows.splice(index, 1); sync(); draw(); }); buttons.append(remove); card.append(buttons); cards.append(card);
      });
    }
    const add = element("button", "button default", "افزودن بخش"); add.type = "button"; add.addEventListener("click", () => { rows.push({ id: `section-${Date.now()}`, type: "features", order: rows.length, visible: true, items: [] }); sync(); draw(); });
    root.append(add); source.before(root); source.hidden = true;
    document.getElementById("publicpage_form")?.addEventListener("submit", sync);
    kind.addEventListener("change", () => { source.hidden = kind.value === "home"; }); draw(); sync();
  }
  document.addEventListener("DOMContentLoaded", render);
})();
