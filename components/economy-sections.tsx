const allocations = [
  ['Team', '500', 'Free · 1 hour'],
  ['GTD', '800', 'Free · 1 hour'],
  ['FCFS', '700', 'Free · 30 minutes'],
  ['Public', '3,000', '0.002 ETH'],
  ['Game packs', '4,870', '$1,500 / $4,000 / $10,000 / $25,000 virtual USD'],
  ['Mythic reserve', '130', 'Held back'],
]

export function RulesAndAllocations() {
  return (
    <section id="allocation" className="chapter rules-chapter" aria-labelledby="allocation-title">
      <div className="chapter-inner">
        <div className="section-heading split-heading">
          <div>
            <h2 id="allocation-title">Allocation</h2>
          </div>
        </div>
        <div className="allocation-table-wrap">
          <table className="allocation-table">
            <caption className="sr-only">10,000-token mint allocation</caption>
            <thead>
              <tr><th scope="col">PHASE</th><th scope="col" className="numeric">NFTS</th><th scope="col">PRICE</th></tr>
            </thead>
            <tbody>
              {allocations.map(([phase, amount, price]) => (
                <tr key={phase}><th scope="row">{phase}</th><td className="numeric">{amount}</td><td>{price}</td></tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th scope="row">TOTAL</th><td className="numeric">10,000</td><td>Ethereum</td></tr>
            </tfoot>
          </table>
        </div>
      </div>
    </section>
  )
}
