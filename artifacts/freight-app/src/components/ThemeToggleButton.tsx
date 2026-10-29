import { useAskoloTheme } from '@workspace/askolo-design-system/theme';
import { AnimatedThemeToggler } from '@/components/reui/ui/animated-theme-toggler';
import { translateText, useLanguage } from '@/i18n';

export function ThemeToggleButton() {
  const { locale } = useLanguage();
  const { preferences, setMode } = useAskoloTheme();
  const label = translateText(
    preferences.mode === 'dark' ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن',
    locale,
  );
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <AnimatedThemeToggler
      className="theme-toggle-button"
      duration={prefersReducedMotion ? 0 : 400}
      theme={preferences.mode}
      onThemeChange={setMode}
      aria-label={label}
      title={label}
    />
  );
}
