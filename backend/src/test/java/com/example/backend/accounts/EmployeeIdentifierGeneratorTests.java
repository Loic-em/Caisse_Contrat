package com.example.backend.accounts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class EmployeeIdentifierGeneratorTests {

    @Mock
    private UserAccountRepository accounts;

    @InjectMocks
    private EmployeeIdentifierGenerator generator;

    @Test
    void createsGlobalPaddedIdentifierWithDepartmentCode() {
        when(accounts.nextEmployeeIdSequence()).thenReturn(42L);

        assertEquals("DIGIN042C", generator.next("Comptabilité"));
        verify(accounts).nextEmployeeIdSequence();
    }

    @Test
    void derivesCodeForAnExistingUnmappedDepartment() {
        when(accounts.nextEmployeeIdSequence()).thenReturn(7L);

        assertEquals("DIGIN007F", generator.next("Finance"));
    }

    @Test
    void rejectsUnsupportedFormatBeforeConsumingASequenceValue() {
        assertThrows(IllegalArgumentException.class, () -> generator.next("!!!"));
        verifyNoInteractions(accounts);
    }

    @Test
    void rejectsSequencesOutsideTheThreeDigitFormat() {
        when(accounts.nextEmployeeIdSequence()).thenReturn(1000L);

        assertThrows(IllegalStateException.class, () -> generator.next("DEV"));
    }
}
