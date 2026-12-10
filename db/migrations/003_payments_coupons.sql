-- ---------------------------------------------------------------------------
-- 003_payments_coupons.sql — paid courses, coupons, mock payments
-- Mock/manual payment flow only: no real gateway is involved.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS lms_coupon (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  code VARCHAR(50) NOT NULL UNIQUE,
  discount_type ENUM('percent', 'fixed') NOT NULL,
  discount_value DECIMAL(10, 2) NOT NULL,
  max_uses INT NULL,
  used_count INT NOT NULL DEFAULT 0,
  valid_from DATETIME NULL,
  valid_until DATETIME NULL,
  course_id CHAR(36) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by CHAR(36) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_coupon_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  CONSTRAINT fk_coupon_created_by FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE SET NULL,
  INDEX idx_coupon_code (code),
  INDEX idx_coupon_course_id (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lms_payment (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id CHAR(36) NOT NULL,
  course_id CHAR(36) NOT NULL,
  coupon_id CHAR(36) NULL,
  amount DECIMAL(10, 2) NOT NULL,
  discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
  final_amount DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'IDR',
  status ENUM('pending', 'completed', 'failed', 'refunded') NOT NULL DEFAULT 'pending',
  payment_method ENUM('mock_qris', 'mock_card', 'manual_transfer') NOT NULL DEFAULT 'mock_qris',
  reference_code VARCHAR(50) NOT NULL UNIQUE,
  paid_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_payment_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_payment_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  CONSTRAINT fk_payment_coupon FOREIGN KEY (coupon_id)
    REFERENCES lms_coupon (id) ON DELETE SET NULL,
  INDEX idx_payment_user_id (user_id),
  INDEX idx_payment_course_id (course_id),
  INDEX idx_payment_reference_code (reference_code),
  INDEX idx_payment_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
