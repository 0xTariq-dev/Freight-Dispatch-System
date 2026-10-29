import { Languages } from 'lucide-react';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';
import { translateText, useLanguage } from '@/i18n';

export function LanguageSwitcher() {
  const { locale, setLocale } = useLanguage();
  const target = locale === 'ar' ? 'en' : 'ar';
  const targetLabel = translateText(target === 'en' ? 'التبديل إلى الإنجليزية' : 'التبديل إلى العربية', locale);

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="language-switcher"
      aria-label={targetLabel}
      title={targetLabel}
      onClick={() => setLocale(target)}
    >
      <Languages aria-hidden="true" size={16} />
      <span>{locale === 'ar' ? 'EN' : 'العربية'}</span>
    </Button>
  );
}
