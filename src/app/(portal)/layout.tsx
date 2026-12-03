// The portal's chrome now lives in each page's <Screen> hero (the car-rental
// look): a blue header the page's own content sheet slides up over. This
// layout only keeps the public surface light.
export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return <div className="force-light text-foreground">{children}</div>;
}
