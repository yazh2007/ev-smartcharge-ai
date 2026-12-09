-- EV SmartCharge AI - MySQL 8.0 Relational Schema
CREATE DATABASE IF NOT EXISTS ev_smartcharge CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ev_smartcharge;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(180) NOT NULL UNIQUE,
    mobile_number VARCHAR(30) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    city VARCHAR(100) NOT NULL,
    ev_model VARCHAR(120) NOT NULL,
    role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS charging_stations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    location VARCHAR(255) NOT NULL,
    city VARCHAR(100) NOT NULL,
    latitude DOUBLE NOT NULL,
    longitude DOUBLE NOT NULL,
    total_slots INT NOT NULL DEFAULT 4,
    charging_speed_kw INT NOT NULL DEFAULT 50,
    charging_speed_tier VARCHAR(40) NOT NULL DEFAULT 'Fast DC',
    connector_types VARCHAR(180) NOT NULL,
    cost_per_kwh DECIMAL(8, 2) NOT NULL DEFAULT 15.00,
    operating_status ENUM('Operational', 'Maintenance', 'Offline') NOT NULL DEFAULT 'Operational',
    is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS charging_slots (
    id INT AUTO_INCREMENT PRIMARY KEY,
    station_id INT NOT NULL,
    slot_code VARCHAR(30) NOT NULL,
    connector_type VARCHAR(50) NOT NULL,
    power_kw INT NOT NULL DEFAULT 50,
    status ENUM('available', 'occupied', 'reserved', 'offline') NOT NULL DEFAULT 'available',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_slot_station FOREIGN KEY (station_id) REFERENCES charging_stations(id) ON DELETE CASCADE,
    UNIQUE KEY uq_station_slot_code (station_id, slot_code)
);

CREATE TABLE IF NOT EXISTS reservations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    station_id INT NOT NULL,
    slot_id INT NOT NULL,
    reservation_date VARCHAR(20) NOT NULL,
    time_slot VARCHAR(30) NOT NULL,
    status ENUM('confirmed', 'active', 'completed', 'cancelled') NOT NULL DEFAULT 'confirmed',
    notes VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_res_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_res_station FOREIGN KEY (station_id) REFERENCES charging_stations(id) ON DELETE CASCADE,
    CONSTRAINT fk_res_slot FOREIGN KEY (slot_id) REFERENCES charging_slots(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS charging_sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    station_id INT NOT NULL,
    slot_id INT NOT NULL,
    start_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    end_time TIMESTAMP NULL,
    energy_kwh DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    cost_total DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    status ENUM('active', 'completed') NOT NULL DEFAULT 'active',
    is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT fk_sess_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_sess_station FOREIGN KEY (station_id) REFERENCES charging_stations(id) ON DELETE CASCADE,
    CONSTRAINT fk_sess_slot FOREIGN KEY (slot_id) REFERENCES charging_slots(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    station_id INT NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    channel VARCHAR(40) NOT NULL DEFAULT 'in_app',
    delivery_status VARCHAR(50) NOT NULL DEFAULT 'sent',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_notif_station FOREIGN KEY (station_id) REFERENCES charging_stations(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS waiting_list (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    station_id INT NOT NULL,
    request_type ENUM('availability_alert', 'reservation_waitlist') NOT NULL DEFAULT 'availability_alert',
    preferred_date VARCHAR(20) NULL,
    preferred_time VARCHAR(30) NULL,
    notify_in_app BOOLEAN NOT NULL DEFAULT TRUE,
    notify_email BOOLEAN NOT NULL DEFAULT TRUE,
    notify_sms BOOLEAN NOT NULL DEFAULT FALSE,
    status ENUM('waiting', 'notified', 'cancelled') NOT NULL DEFAULT 'waiting',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    notified_at TIMESTAMP NULL,
    CONSTRAINT fk_wait_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_wait_station FOREIGN KEY (station_id) REFERENCES charging_stations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS prediction_results (
    id INT AUTO_INCREMENT PRIMARY KEY,
    station_id INT NULL,
    model_name VARCHAR(80) NOT NULL,
    horizon VARCHAR(30) NOT NULL,
    target_timestamp VARCHAR(40) NOT NULL,
    predicted_demand_kwh DECIMAL(10, 2) NOT NULL,
    predicted_sessions INT NOT NULL,
    confidence_lower DECIMAL(10, 2) NOT NULL,
    confidence_upper DECIMAL(10, 2) NOT NULL,
    is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pred_station FOREIGN KEY (station_id) REFERENCES charging_stations(id) ON DELETE CASCADE
);
