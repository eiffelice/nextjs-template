export function JsonLd({ items }: { items: Record<string, unknown>[] }) {
  return <>{items.map((item, index) => <script key={index} type="application/ld+json"
    dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', ...item }).replace(/</g, '\\u003c') }} />)}</>;
}
