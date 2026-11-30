CREATE TABLE IF NOT EXISTS message_threads (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  pharmacy_id INT NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_message_participants (customer_id, pharmacy_id),
  KEY idx_message_pharmacy (pharmacy_id, id),
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS thread_messages (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  thread_id INT NOT NULL,
  sender_role ENUM('customer','pharmacy') NOT NULL,
  body VARCHAR(1000) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_thread_message (thread_id, id),
  FOREIGN KEY (thread_id) REFERENCES message_threads(id) ON DELETE CASCADE
);
