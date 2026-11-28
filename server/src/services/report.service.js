import * as reportRepo from '../repositories/report.repository.js';
import * as outletRepo from '../repositories/outlet.repository.js';
import AppError from '../utils/AppError.js';

export async function revenueByOutlet(filters) {
  const outlets = await reportRepo.revenueByOutlet(filters);

  // grand total across outlets, summed in cents to avoid float drift
  const totalCents = outlets.reduce((sum, o) => sum + Math.round(o.totalRevenue * 100), 0);
  const totalSales = outlets.reduce((sum, o) => sum + o.saleCount, 0);

  return {
    outlets,
    summary: { totalRevenue: totalCents / 100, totalSales },
  };
}

export async function topItemsByOutlet(filters) {
  if (filters.outletId) {
    const outlet = await outletRepo.findById(filters.outletId);
    if (!outlet) throw AppError.notFound(`Outlet ${filters.outletId} not found`);
  }
  return reportRepo.topItemsByOutlet(filters);
}
