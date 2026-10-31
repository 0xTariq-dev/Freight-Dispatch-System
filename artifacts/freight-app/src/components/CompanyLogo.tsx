type CompanyLogoProps = {
  resolution: 96 | 120;
  className?: string;
  alt?: string;
};

export function CompanyLogo({
  resolution,
  className,
  alt = '',
}: CompanyLogoProps) {
  return (
    <img
      className={className}
      src={`${import.meta.env.BASE_URL}company-logo-${resolution}.png`}
      alt={alt}
      decoding="async"
      draggable={false}
    />
  );
}
