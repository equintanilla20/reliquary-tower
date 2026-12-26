FROM amazoncorretto:21-alpine

RUN addgroup -S app && adduser -S app -G app

WORKDIR /app

ARG JAR_FILE=target/*.jar
COPY --chown=app:app ${JAR_FILE} /app/app.jar

USER app

ENV JAVA_OPTS="-XX:MaxRAMPercentage=70.0"

EXPOSE 8080

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
