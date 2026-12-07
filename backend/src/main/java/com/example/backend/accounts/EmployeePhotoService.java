package com.example.backend.accounts;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Base64;
import java.time.Clock;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class EmployeePhotoService {

    private static final int MAX_BYTES = 3 * 1024 * 1024;
    private static final int MAX_DIMENSION = 6000;
    private final EmployeePhotoRepository photos;
    private final Clock clock;

    public EmployeePhotoService(EmployeePhotoRepository photos) {
        this.photos = photos;
        this.clock = Clock.systemUTC();
    }

    public Photo decodeDataUrl(String dataUrl) {
        if (dataUrl == null || dataUrl.isBlank()) {
            throw new IllegalArgumentException("La photo de l’employé est obligatoire.");
        }
        String contentType;
        String encoded;
        if (dataUrl.startsWith("data:image/jpeg;base64,")) {
            contentType = "image/jpeg";
            encoded = dataUrl.substring("data:image/jpeg;base64,".length());
        } else if (dataUrl.startsWith("data:image/png;base64,")) {
            contentType = "image/png";
            encoded = dataUrl.substring("data:image/png;base64,".length());
        } else {
            throw new IllegalArgumentException("La photo doit être au format JPEG ou PNG.");
        }

        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(encoded);
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("Le fichier photo transmis n’est pas valide.", exception);
        }
        validateImage(bytes, contentType);
        return new Photo(bytes, contentType);
    }

    public Photo validateUpload(byte[] bytes, String contentType) {
        if (!"image/jpeg".equals(contentType) && !"image/png".equals(contentType)) {
            throw new IllegalArgumentException("La photo doit être au format JPEG ou PNG.");
        }
        validateImage(bytes, contentType);
        return new Photo(bytes, contentType);
    }

    @Transactional
    public void store(UserAccount account, Photo photo) {
        photos.save(new EmployeePhoto(account, photo.bytes(), photo.contentType(), clock.instant()));
    }

    @Transactional(readOnly = true)
    public Optional<StoredPhoto> get(UUID accountId) {
        return photos.findById(accountId)
                .map(photo -> new StoredPhoto(photo.getData(), photo.getContentType()));
    }

    @Transactional(readOnly = true)
    public Set<UUID> existingAccountIds(List<UUID> accountIds) {
        if (accountIds.isEmpty()) return Set.of();
        return photos.findExistingAccountIds(accountIds);
    }

    private void validateImage(byte[] bytes, String contentType) {
        if (bytes == null || bytes.length == 0 || bytes.length > MAX_BYTES) {
            throw new IllegalArgumentException("La photo ne peut pas dépasser 3 Mo.");
        }
        try (ByteArrayInputStream input = new ByteArrayInputStream(bytes)) {
            var image = ImageIO.read(input);
            if (image == null || image.getWidth() > MAX_DIMENSION || image.getHeight() > MAX_DIMENSION) {
                throw new IllegalArgumentException("Le fichier transmis n’est pas une image JPEG ou PNG valide.");
            }
            String expectedFormat = contentType.equals("image/png") ? "png" : "jpeg";
            try (var imageInput = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
                var readers = ImageIO.getImageReaders(imageInput);
                if (!readers.hasNext()) {
                    throw new IllegalArgumentException("Le format de la photo n’est pas pris en charge.");
                }
                var reader = readers.next();
                try {
                    reader.setInput(imageInput, true, true);
                    if (!expectedFormat.equalsIgnoreCase(reader.getFormatName())) {
                        throw new IllegalArgumentException("Le type réel du fichier ne correspond pas à son format annoncé.");
                    }
                } finally {
                    reader.dispose();
                }
            }
            if (contentType.isBlank()) {
                throw new IllegalArgumentException("Le format de la photo n’est pas pris en charge.");
            }
        } catch (IOException exception) {
            throw new IllegalArgumentException("Impossible de lire la photo transmise.", exception);
        }
    }

    public record Photo(byte[] bytes, String contentType) {
        public Photo {
            bytes = bytes.clone();
        }

        @Override
        public byte[] bytes() {
            return bytes.clone();
        }
    }

    public record StoredPhoto(byte[] bytes, String contentType) {
        public StoredPhoto {
            bytes = bytes.clone();
        }

        @Override
        public byte[] bytes() {
            return bytes.clone();
        }
    }
}
