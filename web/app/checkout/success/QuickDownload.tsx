export default function QuickDownload({ items }: { items: { sku: string; title: string }[] }) {
  return (
    <section className="success-quickdl" id="downloads" aria-labelledby="downloads-heading">
      <h2 id="downloads-heading">購入したプリント</h2>
      <ul className="success-quickdl-list">
        {items.map(({ sku, title }) => (
          <li key={sku} className="success-quickdl-item">
            <span className="success-quickdl-name">{title}</span>
            <a href={`#settings-${sku}`} aria-label={`${title} の印刷設定へ`}>印刷設定へ ↓</a>
            <div id={`quick-${sku}`} />
          </li>
        ))}
      </ul>
    </section>
  );
}
