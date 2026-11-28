import { withTransaction } from '../db/pool.js';
import * as outletRepo from '../repositories/outlet.repository.js';
import * as outletMenuRepo from '../repositories/outletMenu.repository.js';
import * as inventoryRepo from '../repositories/inventory.repository.js';
import * as saleRepo from '../repositories/sale.repository.js';
import AppError from '../utils/AppError.js';

// [{id:2,q:1},{id:1,q:2},{id:2,q:3}] -> [{id:1,q:2},{id:2,q:4}]
// Merged so each item is deducted once, sorted so every sale locks
// inventory rows in the SAME order (see step 4 below).
function normalizeLines(items) {
  const byId = new Map();
  for (const { menuItemId, quantity } of items) {
    byId.set(menuItemId, (byId.get(menuItemId) ?? 0) + quantity);
  }
  return [...byId.entries()]
    .map(([menuItemId, quantity]) => ({ menuItemId, quantity }))
    .sort((a, b) => a.menuItemId - b.menuItemId);
}

// Creates one sale. Everything happens in ONE transaction: if any step
// throws, ROLLBACK undoes the stock deductions and the receipt number.
export async function createSale(outletId, { items }) {
  const lines = normalizeLines(items);

  return withTransaction(async (client) => {
    // 1. outlet must exist and be open
    const outlet = await outletRepo.findById(outletId, client);
    if (!outlet) throw AppError.notFound(`Outlet ${outletId} not found`);
    if (!outlet.isActive) throw AppError.badRequest(`Outlet ${outlet.code} is inactive`);

    // 2. every item must be on THIS outlet's menu and sellable.
    //    Also gives us the outlet price + name to snapshot into sale_items.
    const menuRows = await outletMenuRepo.findForSale(
      outletId,
      lines.map((l) => l.menuItemId),
      client,
    );
    const menuById = new Map(menuRows.map((r) => [r.menuItemId, r]));

    const notOnMenu = lines
      .filter((l) => !menuById.has(l.menuItemId))
      .map((l) => l.menuItemId);
    if (notOnMenu.length) {
      throw AppError.badRequest("Some items are not on this outlet's menu", {
        menuItemIds: notOnMenu,
      });
    }
    const notSellable = lines
      .filter((l) => !menuById.get(l.menuItemId).sellable)
      .map((l) => l.menuItemId);
    if (notSellable.length) {
      throw AppError.badRequest('Some items are currently unavailable', {
        menuItemIds: notSellable,
      });
    }

    // 3. deduct stock, one atomic UPDATE per line (same query as step 4's adjust).
    //    Each UPDATE locks that inventory row until COMMIT, so a parallel sale
    //    for the same item waits here and then sees the reduced stock.
    //
    //    Lines are sorted by menuItemId, so all sales lock rows in the same
    //    order. Without that: sale A locks burger then waits for fries,
    //    sale B locks fries then waits for burger -> deadlock.
    //
    //    A failed line doesn't raise an error (it just updates 0 rows), so we
    //    keep going and report ALL short items at once - better for the cashier.
    const shortages = [];
    for (const line of lines) {
      const updated = await inventoryRepo.adjustQuantity(
        outletId,
        line.menuItemId,
        -line.quantity,
        client,
      );
      if (!updated) {
        const current = await inventoryRepo.findOne(outletId, line.menuItemId, client);
        shortages.push({
          menuItemId: line.menuItemId,
          name: menuById.get(line.menuItemId).name,
          requested: line.quantity,
          available: current?.quantity ?? 0,
        });
      }
    }
    if (shortages.length) {
      throw AppError.conflict('Insufficient stock', { items: shortages }); // -> ROLLBACK
    }

    // 4. receipt number LAST. This locks the outlet's counter row, which makes
    //    ALL sales at this outlet wait for each other. Taking it last keeps
    //    that wait as short as possible (only the inserts below).
    const receiptNo = await saleRepo.nextReceiptNumber(outletId, client);

    // 5. save the sale with snapshotted prices/names, then the exact total
    const saleId = await saleRepo.insertSale({ outletId, receiptNo }, client);
    await saleRepo.insertItems(
      saleId,
      lines.map((l) => ({
        ...l,
        name: menuById.get(l.menuItemId).name,
        unitPrice: menuById.get(l.menuItemId).unitPrice,
      })),
      client,
    );
    await saleRepo.updateTotal(saleId, client);

    return saleRepo.findById(outletId, saleId, client);
  });
}

export async function getSale(outletId, saleId) {
  const sale = await saleRepo.findById(outletId, saleId);
  if (!sale) throw AppError.notFound(`Sale ${saleId} not found at outlet ${outletId}`);
  return sale;
}

export async function listSales(outletId, filters) {
  const outlet = await outletRepo.findById(outletId);
  if (!outlet) throw AppError.notFound(`Outlet ${outletId} not found`);
  return saleRepo.findByOutlet(outletId, filters);
}
