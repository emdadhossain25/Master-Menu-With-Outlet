import { formatDateTime, formatMoney } from '../utils/format.js';

// A sale as the customer sees it. Used right after checkout and in sales history.
// Prices are the ones snapshotted on the sale, not today's menu prices.
export default function Receipt({ sale }) {
  return (
    <div className="receipt">
      <div className="receipt-head">
        <strong className="mono">{sale.receiptNumber}</strong>
        <span className="muted small">{formatDateTime(sale.createdAt)}</span>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>Item</th>
            <th className="num">Qty</th>
            <th className="num">Price</th>
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {sale.items.map((line) => (
            <tr key={line.menuItemId}>
              <td>{line.name}</td>
              <td className="num">{line.quantity}</td>
              <td className="num">{formatMoney(line.unitPrice)}</td>
              <td className="num">{formatMoney(line.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={3}>Total</th>
            <th className="num">{formatMoney(sale.totalAmount)}</th>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
