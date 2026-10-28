import { useState } from 'react';
import { Box, LayoutDashboard, Menu, Package, ReceiptText, Truck, Users } from 'lucide-react';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';

const navItems = [
  { label: 'نظرة عامة', icon: LayoutDashboard },
  { label: 'الشحنات', icon: Truck },
  { label: 'العملاء', icon: Users },
  { label: 'المخزون', icon: Package },
  { label: 'الإيصالات', icon: ReceiptText },
  { label: 'التقارير', icon: Box },
];

export function Current() {
  const [expanded, setExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <main className="preview-root dark" dir="ltr">
      <div className="preview-app current-app">
        <aside className={`preview-side ${expanded || mobileOpen ? 'is-expanded' : ''} ${mobileOpen ? 'mobile-open' : ''}`} onMouseEnter={() => setExpanded(true)} onMouseLeave={() => setExpanded(false)}>
          <div className="preview-brand">
            <Button variant="ghost" size="icon" aria-label="فريت مانجر"><span className="preview-logo"><Truck size={19} /></span></Button>
            {expanded && <span className="preview-brand-copy" dir="rtl">فريت مانجر<small>مركز العمليات</small></span>}
          </div>
          <nav className="preview-nav" aria-label="التنقل الرئيسي">
            {navItems.map(({ label, icon: Icon }, index) => (
              <a href="#" key={label} className={`preview-link ${index === 1 ? 'is-active' : ''}`} title={!expanded ? label : undefined}>
                <Icon size={17} /><span dir="rtl">{expanded ? label : ''}</span>
              </a>
            ))}
          </nav>
          <div className="preview-system"><span className="preview-dot" />{expanded && <span dir="rtl">الخدمات تعمل بشكل طبيعي</span>}</div>
        </aside>
        <section className="preview-workspace">
          <header className="preview-topbar"><div><Button variant="ghost" size="icon" className="preview-menu" aria-label={mobileOpen ? 'إغلاق القائمة' : 'فتح القائمة'} aria-expanded={mobileOpen} onClick={() => setMobileOpen(value => !value)}><Menu size={18} /></Button><span className="preview-mark"><LayoutDashboard size={14} /></span><span dir="rtl">مساحة العمل</span><b>›</b><strong dir="rtl">الشحنات</strong></div><Button variant="outline" size="sm">دعوة</Button></header>
          <div className="preview-content" dir="rtl">
            <div className="preview-metrics">
              <article><span>وقت التنفيذ</span><strong>42 ث</strong></article>
              <article><span>معدل النجاح</span><strong>99.2%</strong></article>
              <article><span>الشحنات المفتوحة</span><strong>7</strong></article>
            </div>
            <article className="preview-list"><h2>الشحنات الأخيرة</h2><p><i className="preview-dot" /> شحنة إلى الإسكندرية <small>منذ 12 دقيقة</small></p><p><i className="preview-dot" /> استلام من القاهرة <small>منذ ساعة</small></p><p><i className="preview-dot preview-dot-muted" /> تحديث حالة الشحن <small>أمس</small></p></article>
          </div>
        </section>
      </div>
    </main>
  );
}
