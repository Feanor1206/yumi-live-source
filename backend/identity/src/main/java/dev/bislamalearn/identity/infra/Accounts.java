package dev.bislamalearn.identity.infra;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface Accounts extends JpaRepository<Account, UUID> {
    @Query("select account.id from Account account where account.email = :email")
    Optional<UUID> findIdByEmail(String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select account from Account account where account.id = :id")
    Optional<Account> lockById(UUID id);

    @Query("""
            select account from Account account
            where account.id > :after
                and (account.email like :prefix escape '!' or lower(account.displayName) like :prefix escape '!')
            order by account.id asc
            """)
    List<Account> page(String prefix, UUID after, Pageable pageable);
}
