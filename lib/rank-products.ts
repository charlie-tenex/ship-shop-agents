// Each turn has its own sandbox home. Only application-written datasets
// exist when this command runs, before free-form analysis is enabled.
export function rankingCommand(
  inventory: boolean,
  returns: boolean,
  lowStock: boolean,
) {
  return `python3 - <<'PY'
import glob, json
from collections import Counter

def load(kind):
    files = sorted(glob.glob(kind + '-*.json'))
    if not files:
        raise ValueError('Missing ' + kind + ' dataset')
    for file in files:
        with open(file) as stream:
            yield from json.load(stream)['data']

sales = {row['productId']: row for row in load('sales')}
def summary(pid):
    row = sales[pid]
    return dict(productId=pid, name=row['product']['name'], unitsSold=row['unitsSold'],
                revenue=f"{row['currency']} {row['revenue']/100:,.2f}")

if ${inventory ? "True" : "False"}:
    stock = {r['productId']:r['stock'] for r in load('inventory')
             if ${lowStock ? "0 < r['stock'] <= 5" : "True"}}
    rows = [dict(summary(p), stock=stock[p]) for p in stock if p in sales and sales[p]['unitsSold'] > 0]
    print('Stock ranked by units sold, matching products:', len(rows))
    print(json.dumps(sorted(rows, key=lambda r:-r['unitsSold'])[:15]))

if ${returns ? "True" : "False"}:
    counts = Counter()
    records = {r['id']:r for r in load('returns')}
    for record in records.values():
        for item in record['items']:
            counts[item['productId']] += item['quantity']
    rates = [(counts[p]/r['unitsSold'],p) for p,r in sales.items() if r['unitsSold'] > 0]
    print('Return rates by units, products with sales:', len(rates))
    print(json.dumps([dict(summary(p), returnedUnits=counts[p], rate=f'{rate:.2%}')
                      for rate,p in sorted(rates,reverse=True)[:15]]))
PY`;
}
