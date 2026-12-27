package dev.iainkirkham.mental_planner_backend.account;

import dev.iainkirkham.mental_planner_backend.config.AuthenticationContext;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Refuses requests from accounts that have just been deleted, except to delete them again. */
@Configuration
public class DeletedAccountInterceptor implements HandlerInterceptor, WebMvcConfigurer {

    private final RecentlyDeletedAccounts recentlyDeleted;
    private final AuthenticationContext authenticationContext;

    public DeletedAccountInterceptor(RecentlyDeletedAccounts recentlyDeleted, AuthenticationContext authenticationContext) {
        this.recentlyDeleted = recentlyDeleted;
        this.authenticationContext = authenticationContext;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns("/api/**").excludePathPatterns("/api/account");
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!recentlyDeleted.contains(authenticationContext.getCurrentUserId())) {
            return true;
        }
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        return false;
    }
}
