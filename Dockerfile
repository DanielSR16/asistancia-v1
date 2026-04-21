# Imagen base oficial de Node.js 18 Alpine (ligera, ideal para Cloud Run)
FROM node:18-alpine

# Directorio de trabajo dentro del contenedor
WORKDIR /app

# Copiar solo los archivos de dependencias primero (aprovecha la caché de Docker)
COPY package.json ./

# Instalar dependencias de producción únicamente
RUN npm install --omit=dev

# Copiar el resto del código fuente
COPY . .

# Cloud Run inyecta las variables de entorno en tiempo de ejecución,
# por lo que NO se copia el archivo .env

# Puerto informativo (Cloud Run usa la variable PORT automáticamente)
# Telegraf en modo polling no requiere puerto expuesto, pero es buena práctica documentarlo
EXPOSE 3000

# Comando de inicio
CMD ["node", "index.js"]
