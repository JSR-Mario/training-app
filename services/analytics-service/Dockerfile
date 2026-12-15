# Build stage
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY .mvn .mvn
COPY pom.xml .
COPY services/api-gateway/pom.xml services/api-gateway/pom.xml
COPY services/auth-service/pom.xml services/auth-service/pom.xml
COPY services/training-service/pom.xml services/training-service/pom.xml
COPY services/analytics-service/pom.xml services/analytics-service/pom.xml
RUN mvn dependency:go-offline -pl services/analytics-service -am -B --no-transfer-progress
COPY services/analytics-service/src services/analytics-service/src
RUN mvn package -pl services/analytics-service -am -DskipTests -B --no-transfer-progress

# Runtime stage
FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S spring && adduser -S spring -G spring
USER spring:spring
WORKDIR /app
COPY --from=build /app/services/analytics-service/target/*.jar app.jar
EXPOSE 8083
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
