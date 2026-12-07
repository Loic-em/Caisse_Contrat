package com.example.backend.accounts;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "employee_photos")
public class EmployeePhoto {

    @Id
    @Column(name = "account_id")
    private UUID accountId;

    @MapsId
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id", nullable = false)
    private UserAccount account;

    @Column(name = "photo_data", nullable = false, columnDefinition = "bytea")
    private byte[] data;

    @Column(name = "photo_content_type", nullable = false, length = 32)
    private String contentType;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected EmployeePhoto() {
    }

    public EmployeePhoto(UserAccount account, byte[] data, String contentType, Instant updatedAt) {
        this.account = account;
        this.data = data.clone();
        this.contentType = contentType;
        this.updatedAt = updatedAt;
    }

    public byte[] getData() {
        return data.clone();
    }

    public String getContentType() {
        return contentType;
    }
}
