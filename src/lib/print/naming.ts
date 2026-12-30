/**
 * Production file naming: OrderID_ProductType_Date_Output, grouped as orders/<OrderID>/.
 * Output identifies the line and, for CSV jobs, the row: L1-PRINT or L1-R0042.
 */
export function printFileName(orderNo: string, fileCode: string, date: Date, lineNo: number, rowIndex: number, format: "pdf" | "png") {
  const day = date.toISOString().slice(0, 10).replaceAll("-", "");
  const output = `L${lineNo}-${rowIndex === 0 ? "PRINT" : `R${String(rowIndex).padStart(4, "0")}`}`;
  return `${orderNo}_${fileCode}_${day}_${output}.${format}`;
}
export const printFilePath = (orderNo: string, filename: string) => `orders/${orderNo}/${filename}`;
