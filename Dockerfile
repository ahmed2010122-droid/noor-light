FROM node:22-slim
WORKDIR /app
COPY package.json server.js core.js reset-password.js ./
COPY public ./public
ENV NODE_ENV=production DATA_DIR=/data TRUST_PROXY=1
RUN mkdir /data && chown node /data
USER node
VOLUME /data
EXPOSE 3000
CMD ["node","server.js"]
