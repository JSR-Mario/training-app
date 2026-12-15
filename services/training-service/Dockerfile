# Build stage
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY .mvn .mvn
COPY pom.xml .
COPY services/api-gateway/pom.xml services/api-gateway/pom.xml
COPY services/auth-service/pom.xml services/auth-service/pom.xml
COPY services/training-service/pom.xml services/training-service/pom.xml
COPY services/analytics-service/pom.xml services/analytics-service/pom.xml
RUN mvn dependency:go-offline -pl services/training-service -am -B --no-transfer-progress
COPY services/training-service/src services/training-service/src
RUN mvn package -pl services/training-service -am -DskipTests -B --no-transfer-progress

# Runtime stage
FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S spring && adduser -S spring -G spring
USER spring:spring
WORKDIR /app
COPY --from=build /app/services/training-service/target/*.jar app.jar
EXPOSE 8082
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
