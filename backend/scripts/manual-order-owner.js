// One atomic MySQL 8 DDL operation, retaining the existing pharmacy foreign key.
async function ensureManualOrderOwner(db) {
  const [rows] = await db.execute(`SELECT COLUMN_NAME FROM information_schema.columns
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='manual_orders' AND COLUMN_NAME='seller_id'`);
  if (rows.length) return;
  await db.queryRaw(`ALTER TABLE manual_orders
    MODIFY COLUMN pharmacy_id INT NULL,
    ADD COLUMN seller_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NULL,
    ADD INDEX idx_manual_seller (seller_id,created_at),
    ADD CONSTRAINT fk_manual_seller FOREIGN KEY (seller_id) REFERENCES users(id)`);
}
module.exports = { ensureManualOrderOwner };
