-- MySQL Schema for Analytics and Transactions (ACID)
-- Roblox Clone Platform

-- ========================================
-- ANALYTICS TABLES
-- ========================================

-- Player sessions
CREATE TABLE IF NOT EXISTS player_sessions (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    game_id VARCHAR(36) NOT NULL,
    server_id VARCHAR(36),
    
    -- Timing
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMP NULL,
    duration_seconds INT DEFAULT 0,
    
    -- Device info
    device_type ENUM('desktop', 'mobile', 'tablet', 'console') DEFAULT 'desktop',
    browser VARCHAR(100),
    os VARCHAR(100),
    country VARCHAR(50),
    
    -- Session stats
    deaths INT DEFAULT 0,
    kills INT DEFAULT 0,
    score BIGINT DEFAULT 0,
    coins_earned INT DEFAULT 0,
    
    -- Indexes
    INDEX idx_user (user_id),
    INDEX idx_game (game_id),
    INDEX idx_started (started_at),
    INDEX idx_country (country)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Game events (for analytics)
CREATE TABLE IF NOT EXISTS game_events (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    event_type VARCHAR(50) NOT NULL,
    user_id VARCHAR(36),
    game_id VARCHAR(36),
    
    -- Event data
    event_data JSON,
    
    -- Metadata
    session_id VARCHAR(36),
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Indexes
    INDEX idx_type (event_type),
    INDEX idx_user (user_id),
    INDEX idx_game (game_id),
    INDEX idx_timestamp (timestamp)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Daily game stats (aggregated)
CREATE TABLE IF NOT EXISTS daily_game_stats (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    game_id VARCHAR(36) NOT NULL,
    date DATE NOT NULL,
    
    -- Stats
    total_plays INT DEFAULT 0,
    unique_players INT DEFAULT 0,
    avg_duration_seconds INT DEFAULT 0,
    new_players INT DEFAULT 0,
    returning_players INT DEFAULT 0,
    
    -- Revenue
    coins_earned_total BIGINT DEFAULT 0,
    robux_spent_total BIGINT DEFAULT 0,
    
    -- Engagement
    likes INT DEFAULT 0,
    dislikes INT DEFAULT 0,
    favorites INT DEFAULT 0,
    
    -- Indexes
    UNIQUE INDEX idx_game_date (game_id, date),
    INDEX idx_date (date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Daily platform stats
CREATE TABLE IF NOT EXISTS daily_platform_stats (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    date DATE NOT NULL,
    
    -- Users
    total_users INT DEFAULT 0,
    new_users INT DEFAULT 0,
    active_users INT DEFAULT 0,
    
    -- Games
    total_games INT DEFAULT 0,
    new_games INT DEFAULT 0,
    
    -- Engagement
    total_plays INT DEFAULT 0,
    total_playtime_hours BIGINT DEFAULT 0,
    
    -- Economy
    coins_circulation BIGINT DEFAULT 0,
    robux_circulation BIGINT DEFAULT 0,
    transactions_count INT DEFAULT 0,
    
    -- Unique constraint
    UNIQUE INDEX idx_date (date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ========================================
-- TRANSACTION LOG (ACID)
-- ========================================

-- Financial transactions (IMPORTANT: ACID compliance)
CREATE TABLE IF NOT EXISTS financial_transactions (
    id VARCHAR(36) PRIMARY KEY,
    
    -- Users
    from_user_id VARCHAR(36),
    to_user_id VARCHAR(36),
    
    -- Transaction
    transaction_type ENUM('earn', 'spend', 'transfer', 'purchase', 'gift', 'admin', 'refund') NOT NULL,
    currency ENUM('robux', 'coins') NOT NULL,
    amount INT NOT NULL,
    
    -- Details
    description VARCHAR(500),
    item_id VARCHAR(36),
    
    -- Status
    status ENUM('pending', 'completed', 'failed', 'refunded') DEFAULT 'completed',
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP NULL,
    
    -- Indexes
    INDEX idx_from_user (from_user_id),
    INDEX idx_to_user (to_user_id),
    INDEX idx_type (transaction_type),
    INDEX idx_currency (currency),
    INDEX idx_created (created_at),
    INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Purchase transactions
CREATE TABLE IF NOT EXISTS purchase_transactions (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    item_id VARCHAR(36) NOT NULL,
    
    -- Pricing
    price INT NOT NULL,
    currency ENUM('robux', 'coins') NOT NULL,
    
    -- Status
    status ENUM('pending', 'completed', 'refunded') DEFAULT 'completed',
    
    -- Timestamps
    purchased_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    refunded_at TIMESTAMP NULL,
    refund_reason VARCHAR(500),
    
    -- Indexes
    INDEX idx_user (user_id),
    INDEX idx_item (item_id),
    INDEX idx_purchased (purchased_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ========================================
-- AUDIT LOG
-- ========================================

-- Admin actions
CREATE TABLE IF NOT EXISTS admin_audit_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    admin_id VARCHAR(36) NOT NULL,
    action VARCHAR(100) NOT NULL,
    
    -- Target
    target_type ENUM('user', 'game', 'item', 'transaction') NOT NULL,
    target_id VARCHAR(36),
    
    -- Details
    details JSON,
    
    -- Timestamp
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Indexes
    INDEX idx_admin (admin_id),
    INDEX idx_action (action),
    INDEX idx_target (target_type, target_id),
    INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ========================================
-- CACHED VIEWS (for dashboard)
-- ========================================

-- Leaderboard (calculated daily)
CREATE TABLE IF NOT EXISTS leaderboard (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    
    -- Score types
    type ENUM('coins', 'games_played', 'games_created', 'followers', 'kills') NOT NULL,
    
    -- Value
    value BIGINT DEFAULT 0,
    rank INT DEFAULT 0,
    
    -- Period
    period ENUM('daily', 'weekly', 'monthly', 'all_time') NOT NULL,
    period_date DATE NOT NULL,
    
    -- Indexes
    UNIQUE INDEX idx_user_type_period (user_id, type, period, period_date),
    INDEX idx_type_period_rank (type, period, period_date, rank)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ========================================
-- STORED PROCEDURES
-- ========================================

DELIMITER //

-- Record player session
CREATE PROCEDURE IF NOT EXISTS record_session(
    IN p_user_id VARCHAR(36),
    IN p_game_id VARCHAR(36),
    IN p_server_id VARCHAR(36),
    IN p_device_type VARCHAR(20),
    IN p_country VARCHAR(50),
    OUT p_session_id VARCHAR(36)
)
BEGIN
    SET p_session_id = UUID();
    
    INSERT INTO player_sessions (id, user_id, game_id, server_id, device_type, country)
    VALUES (p_session_id, p_user_id, p_game_id, p_server_id, p_device_type, p_country);
END //

-- End player session
CREATE PROCEDURE IF NOT EXISTS end_session(
    IN p_session_id VARCHAR(36),
    IN p_deaths INT,
    IN p_kills INT,
    IN p_score BIGINT,
    IN p_coins_earned INT
)
BEGIN
    UPDATE player_sessions
    SET 
        ended_at = CURRENT_TIMESTAMP,
        duration_seconds = TIMESTAMPDIFF(SECOND, started_at, CURRENT_TIMESTAMP),
        deaths = p_deaths,
        kills = p_kills,
        score = p_score,
        coins_earned = p_coins_earned
    WHERE id = p_session_id;
END //

-- Record game event
CREATE PROCEDURE IF NOT EXISTS record_event(
    IN p_event_type VARCHAR(50),
    IN p_user_id VARCHAR(36),
    IN p_game_id VARCHAR(36),
    IN p_session_id VARCHAR(36),
    IN p_event_data JSON
)
BEGIN
    INSERT INTO game_events (event_type, user_id, game_id, session_id, event_data)
    VALUES (p_event_type, p_user_id, p_game_id, p_session_id, p_event_data);
END //

-- Update daily stats
CREATE PROCEDURE IF NOT EXISTS update_daily_stats(
    IN p_game_id VARCHAR(36),
    IN p_date DATE
)
BEGIN
    INSERT INTO daily_game_stats (game_id, date, total_plays, unique_players, avg_duration_seconds)
    SELECT 
        p_game_id,
        p_date,
        COUNT(*),
        COUNT(DISTINCT user_id),
        AVG(duration_seconds)
    FROM player_sessions
    WHERE game_id = p_game_id
      AND DATE(started_at) = p_date
    ON DUPLICATE KEY UPDATE
        total_plays = VALUES(total_plays),
        unique_players = VALUES(unique_players),
        avg_duration_seconds = VALUES(avg_duration_seconds);
END //

DELIMITER ;

-- ========================================
-- INITIAL DATA
-- ========================================

-- Insert today's platform stats
INSERT INTO daily_platform_stats (date, total_users, total_games)
VALUES (CURRENT_DATE(), 0, 0)
ON DUPLICATE KEY UPDATE total_users = total_users;

print("✅ MySQL schema created successfully!");
print("📊 Analytics tables ready");
print("💰 Transaction tables ready (ACID compliant)");
print("📈 Stored procedures created");