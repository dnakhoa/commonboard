/** The CommonBoard mark: three bars of falling height on the accent square. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="#4353D9" />
      <rect x="6.5" y="7" width="4" height="14" rx="1.6" fill="#FFFFFF" />
      <rect x="12" y="7" width="4" height="9.5" rx="1.6" fill="#FFFFFF" fillOpacity="0.8" />
      <rect x="17.5" y="7" width="4" height="5.5" rx="1.6" fill="#FFFFFF" fillOpacity="0.6" />
    </svg>
  );
}
