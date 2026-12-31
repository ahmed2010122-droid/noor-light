FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json server.js core.js more.js daily.js videos.js social.js levels.js quiz.js keep.js push.js reset-password.js ./
RUN npm ci --omit=dev
COPY public ./public
ENV NODE_ENV=production DATA_DIR=/data TRUST_PROXY=1
RUN mkdir /data && chown node /data
USER node
VOLUME /data
EXPOSE 3000
CMD ["node","server.js"]
