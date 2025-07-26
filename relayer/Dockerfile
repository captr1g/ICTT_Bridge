FROM avaplatform/icm-relayer:latest

# Copy configuration
COPY relayer-config.json /app/relayer-config.json

# Create storage directory
RUN mkdir -p /app/storage

# Set working directory
WORKDIR /app

# Expose any needed ports (if applicable)
# EXPOSE 8080

# Run the relayer
CMD ["--config-file", "/app/relayer-config.json"]
