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
            yield json.load(stream)

def periods(kind):
    windows = {}
    for dataset in load(kind):
        meta = dataset['meta']
        key = (meta['from'], meta['to'])
        if kind == 'returns':
            filters = dataset.get('filters', {})
            key += (filters.get('decision') or 'all', filters.get('status') or 'all')
        if key in windows and windows[key] != dataset['data']:
            raise ValueError('Conflicting ' + kind + ' reads for the same period')
        windows[key] = dataset['data']
    return windows

by_date = periods('sales')
if ${returns ? "True" : "False"}:
    returned = periods('returns')
    if {key[:2] for key in returned} != by_date.keys():
        raise ValueError('Sales and returns must cover matching periods')

def summary(pid):
    row = sales[pid]
    return dict(productId=pid, name=row['product']['name'], unitsSold=row['unitsSold'],
                revenue=f"{row['currency']} {row['revenue']/100:,.2f}")

if ${inventory ? "True" : "False"}:
    stock = {r['productId']:r['stock'] for page in load('inventory') for r in page['data']
             if ${lowStock ? "0 < r['stock'] <= 5" : "True"}}

top = 10 if len(by_date) > 1 else 15
reports = []
def emit(*args):
    reports.append(' '.join(map(str,args)))

for window, data in sorted(by_date.items()):
    emit('Period', *window, 'top', top)
    sales = {row['productId']: row for row in data}
    if ${inventory ? "True" : "False"}:
        rows = [dict(summary(p), stock=stock[p]) for p in stock if p in sales and sales[p]['unitsSold'] > 0]
        emit('Stock ranked by units sold, matching products:', len(rows))
        emit(json.dumps(sorted(rows, key=lambda r:-r['unitsSold'])[:top]))

    if ${returns ? "True" : "False"}:
        for key, entries in sorted(returned.items()):
            if key[:2] != window:
                continue
            emit('Decision', key[2], 'status', key[3])
            counts = Counter()
            records = {r['id']:r for r in entries}
            for record in records.values():
                for item in record['items']:
                    counts[item['productId']] += item['quantity']
            rates = [(counts[p]/r['unitsSold'],p) for p,r in sales.items() if r['unitsSold'] > 0]
            emit('Return rates by units, products with sales:', len(rates))
            emit(json.dumps([dict(summary(p), returnedUnits=counts[p], rate=f'{rate:.2%}')
                              for rate,p in sorted(rates,reverse=True)[:top]]))

output = '\\n'.join(reports)
if len(output.encode()) >= 6000:
    raise ValueError('Report exceeds output limit. Request fewer periods or products.')
print(output)
PY`;
}
