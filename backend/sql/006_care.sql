CREATE TABLE IF NOT EXISTS customer_profiles (
  customer_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  profile JSON NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS manual_orders (
  id VARCHAR(40) PRIMARY KEY,
  customer_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  pharmacy_id INT NOT NULL,
  snapshot JSON NOT NULL,
  state ENUM('awaiting_customer','customer_confirmed','issued') NOT NULL DEFAULT 'awaiting_customer',
  created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
  customer_confirmed_at DATETIME(3),
  issued_at DATETIME(3),
  FOREIGN KEY (customer_id) REFERENCES users(id),
  FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id),
  INDEX (customer_id, created_at), INDEX (pharmacy_id, created_at)
);
CREATE TABLE IF NOT EXISTS feedback (
  id INT AUTO_INCREMENT PRIMARY KEY,
  author_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  body TEXT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (author_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS message_images (
  message_id INT PRIMARY KEY,
  image MEDIUMBLOB NOT NULL,
  mime VARCHAR(20) NOT NULL,
  FOREIGN KEY (message_id) REFERENCES thread_messages(id) ON DELETE CASCADE
);
